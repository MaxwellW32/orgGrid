import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Due, Empty, LinkIf, PageHeader, Section, Stat } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { formatDay, formatWeekRange, today } from "@/lib/dates";
import { getPerson } from "@/lib/dal/people";
import { openableProjects } from "@/lib/dal/projects";
import { personReport } from "@/lib/dal/reports";
import { canSeePersonReport } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Track record" };

const timingLabel = {
  early: <span className="text-ok">Early</span>,
  on_time: <span className="text-ok">On time</span>,
  late: <span className="font-semibold text-danger">Late</span>,
  no_due: <span className="text-muted">No due date</span>,
};

export default async function PersonReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  if (!canSeePersonReport(viewer, id)) notFound();
  const person = await getPerson(id).catch((error) => {
    if (error instanceof GuardError) notFound();
    throw error;
  });
  const [report, canOpen] = await Promise.all([personReport(id), openableProjects(viewer)]);
  const overdue = report.openTasks.filter((t) => t.overdue).length;
  const r = report.record;
  const day = today();
  return (
    <>
      <PageHeader
        crumbs={viewer.role === "staff" ? [] : [{ href: "/reports?view=people", label: "Reports" }]}
        title={viewer.userId === id ? "My track record" : `${person.name}: track record`}
        subtitle="On time means finished by the due date the task had then. Moving a date afterwards never changes this record."
        actions={
          <Link className="btn" href={`/people/${id}`}>
            {viewer.userId === id ? "My profile" : "Profile"}
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="On-time rate" value={r.onTimeRate === null ? "—" : `${r.onTimeRate}%`} />
        <Stat label="Finished" value={r.delivered} />
        <Stat label="Finished late" value={r.late} />
        <Stat label="Overdue now" value={overdue} tone={overdue ? "danger" : undefined} />
      </div>
      <div className="grid items-start gap-x-6 lg:grid-cols-[1.6fr_1fr]">
        <Section title="Finished, week by week">
          {report.byWeek.length === 0 ? (
            <Empty>Nothing finished yet.</Empty>
          ) : (
            <ol className="divide-y divide-line">
              {report.byWeek.map((week) => (
                <li key={week.weekStart} className="px-4 py-4">
                  <h3 className="mb-2 font-sans text-sm font-normal text-muted">{formatWeekRange(week.weekStart)}</h3>
                  <ul className="space-y-3">
                    {week.items.map((item) => (
                      <li key={item.id} className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <LinkIf ok={canOpen(item.projectId)} href={`/tasks/${item.id}`}>
                            {item.title}
                          </LinkIf>
                          <div className="text-sm text-muted">
                            {item.parentTitle ? `Part of ${item.parentTitle} · ` : ""}
                            {item.projectName} · {item.deliverableTitle}
                          </div>
                        </div>
                        <div className="shrink-0 text-right text-sm">
                          {timingLabel[item.timing]}
                          {item.dueAtClose ? <div className="text-muted">Due {formatDay(item.dueAtClose)}</div> : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </Section>
        <div>
          <Section title="Open now">
            {report.openTasks.length === 0 ? (
              <Empty>Nothing open.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {report.openTasks.map((t) => (
                  <li key={t.id} className="flex items-start justify-between gap-4 px-4 py-3">
                    <div className="min-w-0">
                      <LinkIf ok={canOpen(t.projectId)} href={`/tasks/${t.id}`}>
                        {t.title}
                      </LinkIf>
                      <div className="text-sm text-muted">
                        {t.parentTitle ? `Part of ${t.parentTitle} · ` : ""}
                        {t.projectName}
                      </div>
                    </div>
                    <span className="shrink-0 text-sm">
                      <Due date={t.dueDate} today={day} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Projects">
            {report.pastProjects.length === 0 ? (
              <Empty>None yet.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {report.pastProjects.map((p) => (
                  <li key={`${p.projectId}-${p.startDate}`} className="px-4 py-3">
                    <LinkIf ok={canOpen(p.projectId)} href={`/projects/${p.projectId}`} className="link-project">
                      {p.projectName}
                    </LinkIf>
                    <div className="text-sm text-muted">{p.organizationName}</div>
                    <div className="text-sm text-muted">
                      {formatDay(p.startDate)} – {p.endDate ? formatDay(p.endDate) : "open"}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
