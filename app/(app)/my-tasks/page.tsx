import type { Metadata } from "next";
import { Board } from "@/components/board";
import { PageHeader } from "@/components/ui";
import { today } from "@/lib/dates";
import { tasksOfPerson } from "@/lib/dal/delivery";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "My tasks" };

export default async function MyTasksPage() {
  const viewer = await requireViewer();
  const tasks = await tasksOfPerson(viewer.userId, { includeDone: true });
  const day = today();
  const overdue = tasks.filter((t) => t.status !== "done" && t.dueDate && t.dueDate < day).length;
  return (
    <>
      <PageHeader
        title="My tasks"
        subtitle={`${tasks.filter((t) => t.status !== "done").length} open${overdue ? ` · ${overdue} overdue` : ""}. Move a task with the status menu on its card; keep the board up to date.`}
      />
      <Board tasks={tasks} today={day} showProject canMove={() => true} />
    </>
  );
}
