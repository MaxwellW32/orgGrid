import Link from "next/link";
import { StatusMenu } from "@/components/status-menu";
import { Due } from "@/components/ui";
import { TASK_STATUS_LABEL, TASK_STATUSES } from "@/lib/constants";
import { addDays, dayOf, type Day } from "@/lib/dates";
import type { TaskRow } from "@/lib/dal/delivery";

/** Tasks in status columns. Done shows the last two weeks only, so the board stays about current work. */
export function Board({ tasks, today, showProject = false, canMove }: { tasks: TaskRow[]; today: Day; showProject?: boolean; canMove: (task: TaskRow) => boolean }) {
  const recent = addDays(today, -14);
  return (
    <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
      {TASK_STATUSES.map((status) => {
        const column = tasks.filter((t) => t.status === status && (status !== "done" || (t.closedAt && dayOf(t.closedAt) >= recent)));
        return (
          <section key={status} aria-label={TASK_STATUS_LABEL[status]}>
            <h2 className="card mb-3 flex items-baseline gap-2 px-4 py-2 font-sans font-semibold">
              {TASK_STATUS_LABEL[status]}
              <span className="text-sm font-normal text-muted">
                {column.length}
                {status === "done" ? " in the last two weeks" : ""}
              </span>
            </h2>
            <ul className="space-y-3">
              {column.length === 0 ? <li className="rounded-lg border border-dashed border-line bg-surface px-4 py-4 text-center text-sm text-muted">Nothing here</li> : null}
              {column.map((t) => (
                <li key={t.id} className="card card-pad">
                  <Link href={`/tasks/${t.id}`} className="font-semibold hover:text-brand hover:underline">
                    {t.title}
                  </Link>
                  {t.description ? <p className="mt-0.5 mb-1 line-clamp-2 text-sm">{t.description}</p> : null}
                  {t.parentTitle ? <div className="text-sm text-muted">Part of {t.parentTitle}</div> : null}
                  <div className="text-sm text-muted">{showProject ? `${t.projectName} · ${t.deliverableTitle}` : t.deliverableTitle}</div>
                  {showProject ? null : <div className="mt-1 text-sm">{t.assigneeName ?? <span className="text-muted">Nobody yet</span>}</div>}
                  {t.status === "blocked" && t.blockedReason ? <div className="mt-2 rounded bg-danger-soft px-2 py-1 text-sm text-danger">Blocked: {t.blockedReason}</div> : null}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <Due date={t.dueDate} closed={t.status === "done"} today={today} />
                    {t.subtaskCount ? (
                      <span className="text-muted">
                        {t.subtasksDone} of {t.subtaskCount} subtasks done
                      </span>
                    ) : null}
                  </div>
                  {canMove(t) ? (
                    <div className="mt-3">
                      <StatusMenu taskId={t.id} status={t.status} title={t.title} openSubtasks={t.subtaskCount - t.subtasksDone} />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
