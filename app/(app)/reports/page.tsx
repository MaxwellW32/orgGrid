import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Empty, PageHeader, Section } from "@/components/ui";
import { peopleReport, projectsReport, sinceFor } from "@/lib/dal/reports";
import { canSeeReports } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Reports" };

const RANGES = [
  ["30", "Last 30 days"],
  ["90", "Last 90 days"],
  ["365", "Last 12 months"],
  ["all", "All time"],
] as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const viewer = await requireViewer();
  if (!canSeeReports(viewer)) redirect(`/reports/people/${viewer.userId}`);
  const range = sinceFor((await searchParams).range);
  const [people, projects] = await Promise.all([peopleReport(range.since), projectsReport()]);
  const rated = people.filter((p) => p.onTimeRate !== null);
  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="On time means a task was done by the due date it had when it was finished; moving a date afterwards never changes the record."
        actions={
          <a className="btn" href={`/api/reports/people?range=${range.key}`}>
            Download CSV
          </a>
        }
      />
      <nav className="mb-4 flex flex-wrap gap-1" aria-label="Period">
        {RANGES.map(([key, label]) => (
          <Link key={key} href={`/reports?range=${key}`} className={`btn btn-sm ${range.key === key ? "btn-primary" : ""}`} aria-current={range.key === key ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <Section title={`Engineers' track record · ${range.label}`}>
        {people.length === 0 ? (
          <Empty>No one yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Delivered</th>
                  <th>On time</th>
                  <th>Late</th>
                  <th>On-time rate</th>
                  <th>Avg days late</th>
                  <th>Open now</th>
                  <th>Overdue now</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link className="link" href={`/reports/people/${p.id}`}>
                        {p.name}
                      </Link>
                      <div className="text-xs text-muted">{p.title}</div>
                    </td>
                    <td>{p.delivered}</td>
                    <td>{p.onTime}</td>
                    <td>{p.late}</td>
                    <td>
                      {p.onTimeRate === null ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <span className={`badge ${p.onTimeRate >= 85 ? "badge-ok" : p.onTimeRate >= 65 ? "badge-warn" : "badge-danger"}`}>{p.onTimeRate}%</span>
                      )}
                    </td>
                    <td>{p.averageDaysLate ?? "—"}</td>
                    <td>{p.openNow}</td>
                    <td>{p.overdueNow ? <span className="font-semibold text-danger">{p.overdueNow}</span> : 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rated.length ? (
          <p className="border-t border-line px-4 py-2 text-xs text-muted">
            Team on-time rate: {Math.round(rated.reduce((s, p) => s + p.onTime, 0) / Math.max(1, rated.reduce((s, p) => s + p.onTime + p.late, 0)) * 100)}% of dated
            tasks.
          </p>
        ) : null}
      </Section>
      <Section title="Projects: deliverables done against due">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Manager</th>
                <th>Deliverables</th>
                <th>Delivered</th>
                <th>Delivered on time</th>
                <th>Due by today</th>
                <th>Overdue</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link className="link" href={`/projects/${p.id}`}>
                      {p.name}
                    </Link>
                    <div className="text-xs text-muted">{p.organizationName}</div>
                  </td>
                  <td>{p.managerName ?? "—"}</td>
                  <td>{p.deliverables}</td>
                  <td>{p.done}</td>
                  <td>{p.doneOnTime}</td>
                  <td>{p.dueByNow}</td>
                  <td>{p.overdue ? <span className="badge badge-danger">{p.overdue} overdue</span> : <span className="badge badge-ok">None</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
