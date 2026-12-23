import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Board } from "@/components/board";
import { PageHeader } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { today } from "@/lib/dates";
import { tasksOfProject } from "@/lib/dal/delivery";
import { loadProject } from "@/lib/dal/projects";
import { canWorkOnTask } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Task board" };

export default async function ProjectBoardPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ person?: string }> }) {
  const [{ id }, { person }] = await Promise.all([params, searchParams]);
  const viewer = await requireViewer();
  const { project, access } = await loadProject(viewer, id).catch((error) => {
    if (error instanceof GuardError) notFound();
    throw error;
  });
  const all = await tasksOfProject(id);
  const people = [...new Map(all.filter((t) => t.assigneeId).map((t) => [t.assigneeId!, t.assigneeName!])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const tasks = person ? all.filter((t) => t.assigneeId === person) : all;
  return (
    <>
      <PageHeader back={{ href: `/projects/${id}`, label: project.name }} title="Task board" subtitle={`${project.organizationName} · ${project.name}`} />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <label>
          <span className="label">Person</span>
          <select className="input" name="person" defaultValue={person ?? ""}>
            <option value="">Everyone</option>
            {people.map(([pid, name]) => (
              <option key={pid} value={pid}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn">Show</button>
      </form>
      <Board tasks={tasks} today={today()} canMove={(t) => canWorkOnTask(viewer, access, t)} />
    </>
  );
}
