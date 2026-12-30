import type { Metadata } from "next";
import { Board } from "@/components/board";
import { Empty, PageHeader } from "@/components/ui";
import { today } from "@/lib/dates";
import { tasksOfPerson } from "@/lib/dal/delivery";
import { getScope } from "@/lib/dal/scope";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "My tasks" };

export default async function MyTasksPage() {
  const viewer = await requireViewer();
  const scope = await getScope(viewer);
  const tasks = await tasksOfPerson(viewer.userId, { includeDone: true, scope });
  const day = today();
  const open = tasks.filter((t) => t.status !== "done").length;
  const overdue = tasks.filter((t) => t.status !== "done" && t.dueDate && t.dueDate < day).length;
  return (
    <>
      <PageHeader
        kind={scope.label ?? undefined}
        title="My tasks"
        subtitle={open ? `${open} open${overdue ? `, ${overdue} overdue` : ""}. Change a task's status on its card as you go.` : "Nothing open right now."}
      />
      {tasks.length ? (
        <Board tasks={tasks} today={day} showProject canMove={() => true} />
      ) : (
        <div className="card">
          <Empty>{scope.label ? `None of your tasks are for ${scope.projectName ?? scope.clientName}.` : "Tasks appear here when a manager gives you one."}</Empty>
        </div>
      )}
    </>
  );
}
