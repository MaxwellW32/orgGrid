import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Empty, LinkIf, WeekStateBadge } from "@/components/ui";
import { TASK_STATUS_LABEL } from "@/lib/constants";
import { addDays, formatDay, formatWeek, formatWeekRange, type Day } from "@/lib/dates";
import type { PlanCell, PlanRow, PlanTask } from "@/lib/dal/plan";
import type { WeekState } from "@/lib/delivery";

type CanOpen = (projectId: string) => boolean;

/** What needs someone's attention comes first. */
const STATE_ORDER: Record<WeekState, number> = { overdue: 0, at_risk: 1, on_track: 2, free: 3 };

/** An arrow at each end of the week (or the weeks) being shown. */
export function WeekNav({ start, thisWeek, weeks = 1, hrefFor }: { start: Day; thisWeek: Day; weeks?: number; hrefFor: (week: Day) => string }) {
  const arrow = "btn px-2";
  const unit = weeks === 1 ? "week" : `${weeks} weeks`;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
      <Link scroll={false} className={arrow} href={hrefFor(addDays(start, -7 * weeks))} aria-label={`Previous ${unit}`}>
        <ChevronLeft aria-hidden size={20} />
      </Link>
      <div className="text-center">
        <div className="font-semibold">
          {weeks > 1 ? `${formatWeek(start)} – ${formatWeek(addDays(start, 7 * weeks - 1))}` : start === thisWeek ? "This week" : formatWeekRange(start)}
        </div>
        {start === thisWeek ? (
          weeks === 1 ? <div className="text-sm text-muted">{formatWeekRange(start)}</div> : null
        ) : (
          <Link scroll={false} className="link text-sm" href={hrefFor(thisWeek)}>
            Back to this week
          </Link>
        )}
      </div>
      <Link scroll={false} className={arrow} href={hrefFor(addDays(start, 7 * weeks))} aria-label={`Next ${unit}`}>
        <ChevronRight aria-hidden size={20} />
      </Link>
    </div>
  );
}

function taskNote(task: PlanTask) {
  if (task.state === "done") return task.late ? "Done, late" : "Done";
  if (task.state === "overdue") return <span className="font-semibold text-danger">Was due {formatDay(task.dueDate)}</span>;
  return `Due ${formatDay(task.dueDate)}${task.status === "in_progress" ? "" : ` · ${TASK_STATUS_LABEL[task.status].toLowerCase()}`}`;
}

/** One week: a row per person with their project and the tasks in it. Whoever needs attention comes first. */
export function PlanWeek({ rows, canOpen, limit, moreHref }: { rows: PlanRow[]; canOpen: CanOpen; limit?: number; moreHref?: string }) {
  if (rows.length === 0) return <Empty>Nobody matches.</Empty>;
  const cellOf = (row: PlanRow): PlanCell => row.cells[0]!;
  const sorted = [...rows].sort((a, b) => STATE_ORDER[cellOf(a).state] - STATE_ORDER[cellOf(b).state] || a.person.name.localeCompare(b.person.name));
  const shown = sorted.slice(0, limit);
  return (
    <>
      <ul className="divide-y divide-line">
        {shown.map((row) => {
          const cell = cellOf(row);
          return (
            <li key={row.person.id} className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 px-4 py-4 xl:grid-cols-[13rem_15rem_1fr_5rem]">
              <div className="min-w-0">
                <Link className="font-semibold hover:text-brand hover:underline" href={`/people/${row.person.id}`}>
                  {row.person.name}
                </Link>
                <div className="text-sm text-muted">{row.person.title}</div>
              </div>
              <div className="text-right xl:order-last">
                <WeekStateBadge state={cell.state} />
              </div>
              <div className="col-span-2 min-w-0 xl:col-span-1">
                {cell.projects.length === 0 ? <span className="text-sm text-muted">On no project</span> : null}
                {cell.projects.map((p) => (
                  <div key={p.id} className="mb-1 last:mb-0">
                    <LinkIf ok={canOpen(p.id)} href={`/projects/${p.id}`} className="link-project">
                      {p.name}
                    </LinkIf>
                    <div className="text-sm text-muted">{p.organizationName}</div>
                  </div>
                ))}
              </div>
              <ul className="col-span-2 min-w-0 space-y-1 xl:col-span-1">
                {cell.tasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span className="min-w-0">
                      <LinkIf ok={canOpen(t.projectId)} href={`/tasks/${t.id}`} className="font-semibold hover:text-brand hover:underline">
                        {t.title}
                      </LinkIf>
                      {t.parentTitle ? <span className="block text-sm text-muted">Part of {t.parentTitle}</span> : null}
                    </span>
                    <span className="text-sm text-muted">{taskNote(t)}</span>
                  </li>
                ))}
                {cell.projects.length && cell.tasks.length === 0 ? <li className="text-sm text-muted">Nothing due</li> : null}
              </ul>
            </li>
          );
        })}
      </ul>
      {moreHref && shown.length < rows.length ? (
        <div className="border-t border-line px-4 py-3 text-center">
          <Link className="link" href={moreHref}>
            See all {rows.length} people
          </Link>
        </div>
      ) : null}
    </>
  );
}

const cellTone: Record<WeekState, string> = { free: "bg-brand-soft/50", on_track: "", at_risk: "bg-warn-soft/50", overdue: "bg-danger-soft/50" };

/** The full schedule: people down the side, several weeks across. Every cell says its state in words. */
export function PlanGrid({ weeks, rows, thisWeek, canOpen }: { weeks: Day[]; rows: PlanRow[]; thisWeek: Day; canOpen: CanOpen }) {
  if (rows.length === 0) return <Empty>Nobody matches.</Empty>;
  return (
    <div className="max-h-[75vh] overflow-auto" tabIndex={0} role="region" aria-label="Full schedule">
      <table className="table min-w-max">
        <thead className="sticky top-0 z-20 bg-surface">
          <tr>
            <th className="sticky left-0 bg-surface">Person</th>
            {weeks.map((w) => (
              <th key={w} className={w === thisWeek ? "bg-brand-soft !text-ink" : ""}>
                {w === thisWeek ? "This week" : `Week of ${formatWeek(w)}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.person.id}>
              <td className="sticky left-0 z-10 max-w-32 bg-surface xl:max-w-none">
                <Link className="text-base font-semibold hover:text-brand hover:underline" href={`/people/${row.person.id}`}>
                  {row.person.name}
                </Link>
                <div className="text-xs text-muted">{row.person.title}</div>
              </td>
              {row.cells.map((cell) => {
                const due = cell.tasks.filter((t) => t.state !== "done").length;
                const done = cell.tasks.length - due;
                return (
                  <td key={cell.weekStart} className={`w-44 max-w-44 ${cellTone[cell.state]}`}>
                    {cell.projects.map((p) => (
                      <div key={p.id} className="truncate" title={`${p.organizationName} · ${p.name}`}>
                        <LinkIf ok={canOpen(p.id)} href={`/projects/${p.id}`} className="font-semibold hover:text-brand hover:underline">
                          {p.name}
                        </LinkIf>
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <WeekStateBadge state={cell.state} />
                      {due ? <span>{due} due</span> : null}
                      {done ? <span>{done} done</span> : null}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
