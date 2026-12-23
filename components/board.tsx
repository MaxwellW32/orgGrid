import Link from "next/link";
import { StatusMenu } from "@/components/task-forms";
import { Due } from "@/components/ui";
import { TASK_STATUS_LABEL, TASK_STATUSES } from "@/lib/constants";
import { addDays, dayOf, type Day } from "@/lib/dates";
import type { TaskRow } from "@/lib/dal/delivery";

/** Tasks in status columns. Done shows the last two weeks only, so the board stays about current work. */
export function Board({ tasks, today, showProject = false, canMove }: { tasks: TaskRow[]; today: Day; showProject?: boolean; canMove: (task: TaskRow) => boolean }) {
  const recent = addDays(today, -14);
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {TASK_STATUSES.map((status) => {
        const column = tasks.filter((t) => t.status === status && (status !== "done" || (t.closedAt && dayOf(t.closedAt) >= recent)));
        return (
          <section key={status} className="rounded-lg border border-line bg-page/60" aria-label={TASK_STATUS_LABEL[status]}>
            <h2 className="flex items-center justify-between border-b border-line px-3 py-2 text-sm font-bold">
              {TASK_STATUS_LABEL[status]}
              <span className="badge badge-muted">{column.length}</span>
            </h2>
            <ul className="space-y-2 p-2">
              {column.length === 0 ? <li className="px-1 py-3 text-center text-xs text-muted">Nothing here</li> : null}
              {column.map((t) => (
                <li key={t.id} className="card p-3 text-sm">
                  <Link href={`/tasks/${t.id}`} className="font-semibold hover:underline">
                    {t.title}
                  </Link>
                  <div className="text-xs text-muted">{showProject ? `${t.projectName} · ${t.deliverableTitle}` : t.deliverableTitle}</div>
                  {!showProject ? <div className="text-xs">{t.assigneeName ?? <span className="text-muted">Unassigned</span>}</div> : null}
                  {t.status === "blocked" && t.blockedReason ? <div className="mt-1 text-xs font-semibold text-danger">Blocked: {t.blockedReason}</div> : null}
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <Due date={t.dueDate} closed={t.status === "done"} today={today} />
                    {t.steps ? <span className="text-muted">{t.stepsDone}/{t.steps} steps</span> : null}
                  </div>
                  {canMove(t) ? (
                    <div className="mt-2">
                      <StatusMenu taskId={t.id} status={t.status} compact />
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
