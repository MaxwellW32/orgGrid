import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Empty, LinkIf, PageHeader, Section, Views } from "@/components/ui";
import { openableProjects } from "@/lib/dal/projects";
import { peopleReport, projectsReport, sinceFor } from "@/lib/dal/reports";
import { canSeeReports, type Viewer } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Reports" };

const RANGES = [
  ["30", "30 days"],
  ["90", "90 days"],
  ["365", "12 months"],
  ["all", "All time"],
] as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string; view?: string }> }) {
  const viewer = await requireViewer();
  if (!canSeeReports(viewer)) redirect(`/reports/people/${viewer.userId}`);
  const params = await searchParams;
  const byProject = params.view === "projects";
  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={byProject ? "Running projects: what was promised, delivered and is overdue." : "Whether people finish on time, by the due date a task had when it was finished."}
        actions={
          <Views
            label="Report"
            items={[
              { href: "/reports", label: "People", active: !byProject },
              { href: "/reports?view=projects", label: "Projects", active: byProject },
            ]}
          />
        }
      />
      {byProject ? <Projects viewer={viewer} /> : <People range={params.range} />}
    </>
  );
}

async function People({ range: key }: { range?: string }) {
  const range = sinceFor(key);
  const people = await peopleReport(range.since);
  // Nobody with nothing finished and nothing open: a row of zeros says nothing.
  const rows = people.filter((p) => p.delivered || p.openNow);
  const onTime = people.reduce((sum, p) => sum + p.onTime, 0);
  const dated = onTime + people.reduce((sum, p) => sum + p.late, 0);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Views label="Period" items={RANGES.map(([k, label]) => ({ href: `/reports?range=${k}`, label, active: range.key === k }))} />
        <a className="btn" href={`/api/reports/people?range=${range.key}`}>
          Download CSV
        </a>
      </div>
      <Section
        title={range.label}
        actions={dated ? <span className="text-sm text-muted">Everyone together: {Math.round((onTime / dated) * 100)}% on time</span> : null}
      >
        {rows.length === 0 ? (
          <Empty>Nothing finished in this period.</Empty>
        ) : (
          <table className="table table-stack">
            <thead>
              <tr>
                <th>Person</th>
                <th>On-time rate</th>
                <th>Finished</th>
                <th>Late</th>
                <th>Average days late</th>
                <th>Open now</th>
                <th>Overdue now</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link className="link" href={`/reports/people/${p.id}`}>
                      {p.name}
                    </Link>
                    <div className="text-xs text-muted">{p.title}</div>
                  </td>
                  <td data-label="On-time rate" className="font-semibold">
                    {p.onTimeRate === null ? <span className="font-normal text-muted">—</span> : `${p.onTimeRate}%`}
                  </td>
                  <td data-label="Finished">{p.delivered}</td>
                  <td data-label="Late">{p.late}</td>
                  <td data-label="Average days late">{p.averageDaysLate || "—"}</td>
                  <td data-label="Open now">{p.openNow}</td>
                  <td data-label="Overdue now">{p.overdueNow ? <span className="font-semibold whitespace-nowrap text-danger">{p.overdueNow}</span> : "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
      {rows.length < people.length ? (
        <p className="card px-4 py-3 text-xs text-muted">
          {people.length - rows.length} people with nothing finished in this period and nothing open aren&apos;t listed.
        </p>
      ) : null}
    </>
  );
}

async function Projects({ viewer }: { viewer: Viewer }) {
  const [projects, canOpen] = await Promise.all([projectsReport(), openableProjects(viewer)]);
  return (
    <Section title={`${projects.length} running ${projects.length === 1 ? "project" : "projects"}`}>
      {projects.length === 0 ? (
        <Empty>No running projects.</Empty>
      ) : (
        <table className="table table-stack">
          <thead>
            <tr>
              <th>Project</th>
              <th>Client</th>
              <th>Manager</th>
              <th>Deliverables</th>
              <th>Due by today</th>
              <th>Delivered</th>
              <th>On time</th>
              <th>Overdue</th>
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id}>
                <td>
                  <LinkIf ok={canOpen(p.id)} href={`/projects/${p.id}`} className="link-project">
                    {p.name}
                  </LinkIf>
                </td>
                <td data-label="Client">{p.organizationName}</td>
                <td data-label="Manager">{p.managerName ?? "None yet"}</td>
                <td data-label="Deliverables">{p.deliverables}</td>
                <td data-label="Due by today">{p.dueByNow}</td>
                <td data-label="Delivered">{p.done}</td>
                <td data-label="On time">{p.doneOnTime}</td>
                <td data-label="Overdue">{p.overdue ? <span className="font-semibold whitespace-nowrap text-danger">{p.overdue}</span> : "None"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}
