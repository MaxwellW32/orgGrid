import type { ReactNode } from "react";
import { StatusMenu } from "@/components/status-menu";
import { Due, Empty, LinkIf, TaskStatusBadge } from "@/components/ui";
import type { Day } from "@/lib/dates";
import { nestSubtasks } from "@/lib/delivery";
import type { TaskRow } from "@/lib/dal/delivery";

// One row for every place work is listed: what it is on the left; who, when and how it's going in columns on the right,
// in the same place on every row whatever its depth. Lines at the left join a task to its deliverable and a subtask to its task.

/** One step of those lines. tee: joins here and runs on; end: joins here, the last one; through: runs past; gap: nothing left to join. */
export type Rail = "tee" | "end" | "through" | "gap";

function RailMark({ rail }: { rail: Rail }) {
  return (
    <span aria-hidden className="relative w-6 shrink-0">
      {rail === "tee" || rail === "through" ? <span className="absolute inset-y-0 left-2.5 border-l border-muted/40" /> : null}
      {rail === "tee" || rail === "end" ? <span className={`absolute top-0 left-2.5 h-5 w-2.5 border-b border-muted/40 ${rail === "end" ? "rounded-bl border-l" : ""}`} /> : null}
    </span>
  );
}

/** The columns, once the list is wide enough for them; before that, who and when go on a line of their own. */
export const COLUMNS = "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-0.5 @xl:grid-cols-[minmax(0,1fr)_var(--person)_9.5rem_7rem]";
export const WITH_PERSON = "[--person:8rem]";

export function ColumnHeads({ first }: { first: string }) {
  return (
    <div aria-hidden className={`hidden border-b border-line px-4 py-2 text-xs font-semibold text-muted @xl:grid ${COLUMNS}`}>
      <span>{first}</span>
      <span>Person</span>
      <span>Due</span>
      <span>Status</span>
    </div>
  );
}

function WorkRow({ rails = [], children, person, due, status }: { rails?: Rail[]; children: ReactNode; person: ReactNode; due: ReactNode; status: ReactNode }) {
  return (
    <div className="flex px-4 text-sm">
      {rails.map((rail, i) => (
        <RailMark key={i} rail={rail} />
      ))}
      <div className={`min-w-0 flex-1 border-t border-line py-2.5 ${COLUMNS}`}>
        <div className="min-w-0">{children}</div>
        <div className="text-right @xl:order-last @xl:text-left">{status}</div>
        <div className="col-span-2 flex flex-wrap gap-x-3 @xl:contents">
          <span className="min-w-0 text-muted empty:hidden @xl:empty:block">{person}</span>
          <span>{due}</span>
        </div>
      </div>
    </div>
  );
}

type RowOptions = { today: Day; canOpen?: (task: TaskRow) => boolean; canMove?: (task: TaskRow) => boolean; note?: (task: TaskRow) => ReactNode; showPerson?: boolean };

export function TaskItem({ task, rails, today, canOpen = () => true, canMove = () => false, note, showPerson = true }: { task: TaskRow; rails?: Rail[] } & RowOptions) {
  const done = task.status === "done";
  return (
    <WorkRow
      rails={rails}
      person={showPerson ? (task.assigneeName ?? "Nobody yet") : null}
      due={<Due date={task.dueDate} closed={done} today={today} />}
      status={canMove(task) ? <StatusMenu taskId={task.id} status={task.status} title={task.title} openSubtasks={task.subtaskCount - task.subtasksDone} /> : <TaskStatusBadge status={task.status} />}
    >
      <LinkIf ok={canOpen(task)} href={`/tasks/${task.id}`} className={`inline-block break-words hover:text-brand hover:underline pointer-coarse:py-1 ${done ? "text-muted" : ""}`}>
        {task.title}
      </LinkIf>
      {task.description && !done ? <p className="line-clamp-2 text-muted">{task.description}</p> : null}
      {note ? <div className="text-muted">{note(task)}</div> : null}
      {task.status === "blocked" && task.blockedReason ? <div className="text-danger">{task.blockedReason}</div> : null}
    </WorkRow>
  );
}

/** Tasks with their subtasks set in under them. `under` when the list itself hangs off something, like a deliverable. */
export function TaskTree({ tasks, under = false, ...options }: { tasks: (TaskRow & { subtasks: TaskRow[] })[]; under?: boolean } & RowOptions) {
  return (
    <ul>
      {tasks.map((t, i) => {
        const last = i === tasks.length - 1;
        return (
          <li key={t.id}>
            <TaskItem task={t} rails={under ? [last ? "end" : "tee"] : []} {...options} />
            {t.subtasks.length ? (
              <ul aria-label={`Subtasks of ${t.title}`}>
                {t.subtasks.map((s, n) => (
                  <li key={s.id}>
                    <TaskItem task={s} rails={[...(under ? [last ? "gap" : "through"] as const : []), n === t.subtasks.length - 1 ? "end" : "tee"]} {...options} note={undefined} />
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** One person's tasks, with their own subtasks under them. A subtask of someone else's task says what it is part of. */
export function TaskList({ tasks, today, canOpen, empty = "No open tasks." }: { tasks: TaskRow[]; today: Day; canOpen: (projectId: string) => boolean; empty?: string }) {
  if (tasks.length === 0) return <Empty>{empty}</Empty>;
  return (
    <div className="@container -mt-px [--person:0rem]">
      <TaskTree
        tasks={nestSubtasks(tasks)}
        today={today}
        canOpen={(t) => canOpen(t.projectId)}
        showPerson={false}
        note={(t) => `${t.parentTitle ? `Part of ${t.parentTitle} · ` : ""}${t.projectName} · ${t.deliverableTitle}${t.subtaskCount ? ` · ${t.subtasksDone} of ${t.subtaskCount} subtasks done` : ""}`}
      />
    </div>
  );
}
