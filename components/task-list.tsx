import type { ReactNode } from "react";
import { Due, Empty, LinkIf, TaskStatusBadge } from "@/components/ui";
import type { Day } from "@/lib/dates";
import { nestSubtasks } from "@/lib/delivery";
import type { TaskRow } from "@/lib/dal/delivery";

/** One person's tasks, with their own subtasks under them. A subtask of someone else's task says what it is part of. */
export function TaskList({ tasks, today, canOpen, empty = "No open tasks." }: { tasks: TaskRow[]; today: Day; canOpen: (projectId: string) => boolean; empty?: string }) {
  if (tasks.length === 0) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-line">
      {nestSubtasks(tasks).map((t) => (
        <li key={t.id} className="px-4 py-3">
          <TaskLine
            task={t}
            today={today}
            canOpen={canOpen(t.projectId)}
            note={`${t.parentTitle ? `Part of ${t.parentTitle} · ` : ""}${t.projectName} · ${t.deliverableTitle}${t.subtaskCount ? ` · ${t.subtasksDone} of ${t.subtaskCount} subtasks done` : ""}`}
          />
          <SubtaskLines tasks={t.subtasks} today={today} canOpen={canOpen(t.projectId)} />
        </li>
      ))}
    </ul>
  );
}

/** `status` replaces the status badge, e.g. with the menu that changes it. */
export function TaskLine({ task, today, canOpen = true, note, status }: { task: TaskRow; today: Day; canOpen?: boolean; note?: string; status?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
      <div className="min-w-0">
        <LinkIf ok={canOpen} href={`/tasks/${task.id}`}>
          {task.title}
        </LinkIf>
        {note ? <div className="text-sm text-muted">{note}</div> : <span className="text-sm text-muted"> · {task.assigneeName ?? "nobody yet"}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Due date={task.dueDate} closed={task.status === "done"} today={today} />
        {status ?? <TaskStatusBadge status={task.status} />}
      </div>
    </div>
  );
}

/** A task's subtasks, set in under it. */
export function SubtaskLines({ tasks, today, canOpen }: { tasks: TaskRow[]; today: Day; canOpen?: boolean }) {
  if (tasks.length === 0) return null;
  return (
    <ul aria-label="Subtasks" className="mt-2 ml-1 space-y-2 border-l-2 border-line pl-4">
      {tasks.map((t) => (
        <li key={t.id}>
          <TaskLine task={t} today={today} canOpen={canOpen} />
        </li>
      ))}
    </ul>
  );
}
