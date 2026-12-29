import { Due, Empty, LinkIf, TaskStatusBadge } from "@/components/ui";
import type { Day } from "@/lib/dates";
import type { TaskRow } from "@/lib/dal/delivery";

export function TaskList({ tasks, today, canOpen, empty = "No open tasks." }: { tasks: TaskRow[]; today: Day; canOpen: (projectId: string) => boolean; empty?: string }) {
  if (tasks.length === 0) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-line">
      {tasks.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3">
          <div className="min-w-0">
            <LinkIf ok={canOpen(t.projectId)} href={`/tasks/${t.id}`}>
              {t.title}
            </LinkIf>
            <div className="text-sm text-muted">
              {t.projectName} · {t.deliverableTitle}
              {t.steps ? ` · ${t.stepsDone} of ${t.steps} steps` : ""}
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Due date={t.dueDate} closed={t.status === "done"} today={today} />
            <TaskStatusBadge status={t.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}
