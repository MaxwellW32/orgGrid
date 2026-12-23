import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty, PageHeader, Section, Stat } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { formatDay, formatMoment, formatWeek } from "@/lib/dates";
import { getPerson } from "@/lib/dal/people";
import { personReport } from "@/lib/dal/reports";
import { canSeePersonReport } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Track record" };

const timingBadge = {
  early: <span className="badge badge-ok">Early</span>,
  on_time: <span className="badge badge-ok">On time</span>,
  late: <span className="badge badge-danger">Late</span>,
  no_due: <span className="badge badge-muted">No due date</span>,
};

export default async function PersonReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  if (!canSeePersonReport(viewer, id)) notFound();
  const person = await getPerson(id).catch((error) => {
    if (error instanceof GuardError) notFound();
    throw error;
  });
  const report = await personReport(id);
  const r = report.record;
  return (
    <>
      <PageHeader
        back={viewer.role === "staff" ? undefined : { href: "/reports", label: "Reports" }}
        title={viewer.userId === id ? "My track record" : `${person.name}: track record`}
        subtitle={
          <>
            {person.title} ·{" "}
            <Link className="link" href={`/people/${id}`}>
              Profile
            </Link>
          </>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Delivered" value={r.delivered} />
        <Stat label="On time" value={r.onTime} tone="ok" />
        <Stat label="Late" value={r.late} tone={r.late ? "danger" : undefined} />
        <Stat label="On-time rate" value={r.onTimeRate === null ? "—" : `${r.onTimeRate}%`} />
        <Stat label="Overdue now" value={report.openTasks.filter((t) => t.overdue).length} tone={report.openTasks.some((t) => t.overdue) ? "danger" : "ok"} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <Section title="Delivered, week by week">
          {report.byWeek.length === 0 ? (
            <Empty>Nothing delivered yet.</Empty>
          ) : (
            <ol className="divide-y divide-line">
              {report.byWeek.map((week) => (
                <li key={week.weekStart} className="px-4 py-3">
                  <div className="mb-1 text-xs font-semibold text-muted uppercase">Week of {formatWeek(week.weekStart)}</div>
                  <ul className="space-y-1">
                    {week.items.map((item) => (
                      <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>
                          <Link className="link" href={`/tasks/${item.id}`}>
                            {item.title}
                          </Link>{" "}
                          <span className="text-muted">
                            · {item.projectName} · {item.deliverableTitle}
                          </span>
                        </span>
                        <span className="flex items-center gap-2 text-xs text-muted">
                          done {formatMoment(item.closedAt)}
                          {item.dueAtClose ? `, due ${formatDay(item.dueAtClose)}` : ""} {timingBadge[item.timing]}
                        </span>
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
                  <li key={t.id} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
                    <Link className="link" href={`/tasks/${t.id}`}>
                      {t.title}
                    </Link>
                    <span className={t.overdue ? "font-semibold text-danger" : "text-muted"}>{t.overdue ? `Overdue · ${formatDay(t.dueDate)}` : formatDay(t.dueDate)}</span>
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
                  <li key={`${p.projectId}-${p.startDate}`} className="px-4 py-2 text-sm">
                    <div className="font-semibold">{p.projectName}</div>
                    <div className="text-xs text-muted">
                      {p.organizationName} · {formatDay(p.startDate)} – {p.endDate ? formatDay(p.endDate) : "open"}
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
