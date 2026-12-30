import { CircleCheck, OctagonAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClientHealthList, WorkLegend, type HealthRow } from "@/components/health";
import { FinishedChart, HealthByClient } from "@/components/report-charts";
import { Empty, NameList, PageHeader, Section, StatList, Views } from "@/components/ui";
import { addDays, formatDay, today } from "@/lib/dates";
import { runningProjectsHealth } from "@/lib/dal/health";
import { openableProjects } from "@/lib/dal/projects";
import { finishedWeeks, peopleReport, sinceFor } from "@/lib/dal/reports";
import { getScope, type ViewerScope } from "@/lib/dal/scope";
import { troubles, verdict, worstFirst, type Health } from "@/lib/health";
import { canSeeReports, type Viewer } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Reports" };

/** How far back the chart of finished work goes. */
const WEEKS = 12;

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
  const byPerson = params.view === "people";
  const scope = await getScope(viewer);
  return (
    <>
      <PageHeader
        kind={scope.label ?? undefined}
        title="Reports"
        subtitle={byPerson ? "Whether people finish on time, by the due date a task had when it was finished." : "How the projects are going, and what the ones in trouble need."}
        actions={
          <Views
            label="Report"
            items={[
              { href: "/reports", label: "Projects", active: !byPerson },
              { href: "/reports?view=people", label: "People", active: byPerson },
            ]}
          />
        }
      />
      {byPerson ? <People range={params.range} scope={scope} /> : <Projects viewer={viewer} scope={scope} />}
    </>
  );
}

async function People({ range: key, scope }: { range?: string; scope: ViewerScope }) {
  const range = sinceFor(key);
  const people = await peopleReport(range.since, scope);
  // Nobody with nothing finished and nothing open: a row of zeros says nothing.
  const rows = people.filter((p) => p.delivered || p.openNow);
  const onTime = people.reduce((sum, p) => sum + p.onTime, 0);
  const dated = onTime + people.reduce((sum, p) => sum + p.late, 0);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Views label="Period" items={RANGES.map(([k, label]) => ({ href: `/reports?view=people&range=${k}`, label, active: range.key === k }))} />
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
      {rows.length < people.length && !scope.label ? (
        <p className="card px-4 py-3 text-xs text-muted">
          {people.length - rows.length} people with nothing finished in this period and nothing open aren&apos;t listed.
        </p>
      ) : null}
    </>
  );
}

/** Is everything okay, and if not, which project needs help? The worst comes first. */
async function Projects({ viewer, scope }: { viewer: Viewer; scope: ViewerScope }) {
  const [all, canOpen, weeks] = await Promise.all([runningProjectsHealth(scope), openableProjects(viewer), finishedWeeks(WEEKS, scope)]);
  const rows = worstFirst(all);
  const day = today();
  const by = (...healths: Health[]) => rows.filter((p) => healths.includes(p.health.health));
  const soon = rows.filter((p) => p.health.next && p.health.next.dueDate <= addDays(day, 14)).sort((a, b) => a.health.next!.dueDate.localeCompare(b.health.next!.dueDate));
  const fine = by("off_track", "attention").length === 0;
  const names = (list: HealthRow[]) =>
    list.map((p) => ({ key: p.id, href: canOpen(p.id) ? `/projects/${p.id}` : `/organizations/${p.organizationId}`, name: p.name, note: p.organizationName, fact: <span className="text-muted">{troubles(p.health) || p.managerName}</span> }));
  if (rows.length === 0) {
    return (
      <div className="card">
        <Empty>{scope.label ? `${scope.clientName} has no running projects.` : "No running projects."}</Empty>
      </div>
    );
  }
  return (
    <>
      <p role="status" className={`mb-4 flex items-center gap-3 rounded-lg px-4 py-3 font-semibold ${fine ? "bg-ok-soft text-ok" : by("off_track").length ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn"}`}>
        {fine ? <CircleCheck aria-hidden size={24} className="shrink-0" /> : <OctagonAlert aria-hidden size={24} className="shrink-0" />}
        {verdict(rows.map((p) => p.health.health))}
      </p>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatList label="Off track" value={by("off_track").length} tone={by("off_track").length ? "danger" : undefined} title="Off track">
          <NameList empty="Nothing is off track." rows={names(by("off_track"))} />
        </StatList>
        <StatList label="Need attention" value={by("attention").length} tone={by("attention").length ? "warn" : undefined} title="Need attention">
          <NameList empty="Nothing needs attention." rows={names(by("attention"))} />
        </StatList>
        <StatList label="On track" value={by("on_track").length} title="On track">
          <NameList empty="No project is on track." rows={names(by("on_track"))} />
        </StatList>
        <StatList label="Delivering within two weeks" value={soon.length} title={`Delivering by ${formatDay(addDays(day, 14))}`}>
          <NameList empty="Nothing is due in the next two weeks." rows={soon.map((p) => ({ ...names([p])[0]!, note: `${p.organizationName} · ${p.health.next!.title}`, fact: formatDay(p.health.next!.dueDate) }))} />
        </StatList>
      </div>
      {/* With a client picked, its projects are the list below: a chart of them would say it twice. */}
      <div className={scope.clientId ? "" : "grid gap-x-6 lg:grid-cols-2"}>
        {scope.clientId ? null : <HealthByClient rows={rows} canOpen={canOpen} />}
        <FinishedChart weeks={weeks} />
      </div>
      <Section title={scope.projectId ? "Project" : scope.clientId ? "Projects" : "Projects by client"} actions={<WorkLegend />}>
        <ClientHealthList rows={rows} canOpen={canOpen} all={Boolean(scope.clientId)} />
      </Section>
      <p className="card px-4 py-3 text-xs text-muted">Off track: a deliverable is late, a task is blocked, or the end date has passed. Needs attention: a task is late, or there is no manager, team or plan yet.</p>
    </>
  );
}
