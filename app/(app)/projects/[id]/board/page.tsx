import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Board } from "@/components/board";
import { FilterBar, Options, PageHeader } from "@/components/ui";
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
      <PageHeader
        crumbs={[
          { href: `/organizations/${project.organizationId}`, label: project.organizationName },
          { href: `/projects/${id}`, label: project.name },
        ]}
        title="Task board"
        subtitle={`Every task and subtask on ${project.name}, by status.`}
      />
      <FilterBar clearHref={person ? `/projects/${id}/board` : null}>
        <label className="col-span-2">
          <span className="label">Person</span>
          <select className="input" name="person" defaultValue={person ?? ""}>
            <Options items={people.map(([pid, name]) => ({ id: pid, name }))} empty="Everyone" />
          </select>
        </label>
      </FilterBar>
      <Board tasks={tasks} today={today()} canMove={(t) => canWorkOnTask(viewer, access, t)} />
    </>
  );
}
