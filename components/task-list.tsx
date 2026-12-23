import Link from "next/link";
import { Due, Empty, TaskStatusBadge } from "@/components/ui";
import type { Day } from "@/lib/dates";
import type { TaskRow } from "@/lib/dal/delivery";

export function TaskList({ tasks, today, showProject = false, showAssignee = false }: { tasks: TaskRow[]; today: Day; showProject?: boolean; showAssignee?: boolean }) {
  if (tasks.length === 0) return <Empty>No tasks.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Task</th>
            {showProject ? <th>Project · deliverable</th> : <th>Deliverable</th>}
            {showAssignee ? <th>Assignee</th> : null}
            <th>Due</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t) => (
            <tr key={t.id}>
              <td>
                <Link className="link" href={`/tasks/${t.id}`}>
                  {t.title}
                </Link>
                {t.steps ? <div className="text-xs text-muted">{t.stepsDone}/{t.steps} steps</div> : null}
              </td>
              <td className="text-muted">{showProject ? `${t.projectName} · ${t.deliverableTitle}` : t.deliverableTitle}</td>
              {showAssignee ? <td>{t.assigneeName ?? <span className="text-muted">Unassigned</span>}</td> : null}
              <td>
                <Due date={t.dueDate} closed={t.status === "done"} today={today} />
              </td>
              <td>
                <TaskStatusBadge status={t.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
