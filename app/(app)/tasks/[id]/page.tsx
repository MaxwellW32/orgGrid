import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "@/components/history";
import { AddStepForm, CommentForm, EditTaskForm, StatusMenu, StepToggle } from "@/components/task-forms";
import { Due, PageHeader, Section, TaskStatusBadge } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { formatMoment, today } from "@/lib/dates";
import { closedTiming } from "@/lib/delivery";
import { historyOf } from "@/lib/dal/audit";
import { commentsOf, getTask, stepsOf } from "@/lib/dal/delivery";
import { loadProject, projectTeam } from "@/lib/dal/projects";
import { canPlanProject, canWorkOnTask } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Task" };

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  const notFoundOnGuard = (error: unknown) => {
    if (error instanceof GuardError) notFound();
    throw error;
  };
  const task = await getTask(id).catch(notFoundOnGuard);
  const { project, access } = await loadProject(viewer, task.projectId).catch(notFoundOnGuard);
  const [steps, comments, history, team] = await Promise.all([stepsOf(id), commentsOf(id), historyOf("task", id), projectTeam([project.id])]);
  const day = today();
  const worker = canWorkOnTask(viewer, access, task);
  const planner = canPlanProject(viewer, access);
  const people = [
    ...(project.managerId && project.managerName ? [{ id: project.managerId, name: `${project.managerName} (manager)` }] : []),
    ...[...new Map((team.get(project.id) ?? []).filter((m) => m.endDate === null || m.endDate >= day).map((m) => [m.userId, { id: m.userId, name: m.name }])).values()],
  ];
  const timing = task.closedAt ? closedTiming(task.closedAt, task.dueAtClose) : null;

  return (
    <>
      <PageHeader
        back={{ href: `/projects/${project.id}#deliverable-${task.deliverableId}`, label: `${project.name} · ${task.deliverableTitle}` }}
        title={task.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <TaskStatusBadge status={task.status} /> {task.assigneeName ?? "Unassigned"} · Due: <Due date={task.dueDate} closed={task.status === "done"} today={day} />
            {task.closedAt ? ` · done ${formatMoment(task.closedAt)}${timing === "late" ? " (late)" : timing === "no_due" ? "" : " (on time)"}` : ""}
          </span>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <div>
          {worker ? (
            <Section title="Status">
              <div className="p-4">
                <StatusMenu taskId={task.id} status={task.status} />
                {task.status === "blocked" && task.blockedReason ? <p className="mt-2 text-sm font-semibold text-danger">Blocked: {task.blockedReason}</p> : null}
              </div>
            </Section>
          ) : null}
          {planner ? (
            <Section title="Details">
              <EditTaskForm task={task} people={people} />
            </Section>
          ) : task.description ? (
            <Section title="Details">
              <p className="p-4 text-sm whitespace-pre-wrap">{task.description}</p>
            </Section>
          ) : null}
          <Section title="Comments">
            <CommentForm taskId={task.id} />
            <ol className="divide-y divide-line border-t border-line">
              {comments.map((c) => (
                <li key={c.id} className="px-4 py-3 text-sm">
                  <div className="text-xs text-muted">
                    <strong className="text-ink">{c.authorName ?? "Someone"}</strong> · {formatMoment(c.createdAt)}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                </li>
              ))}
            </ol>
          </Section>
        </div>
        <div>
          <Section title={`Steps (${steps.filter((s) => s.done).length}/${steps.length})`}>
            <ul className="space-y-2 p-4">
              {steps.map((s) => (
                <li key={s.id}>
                  <StepToggle id={s.id} label={s.label} done={s.done} disabled={!worker} />
                </li>
              ))}
              {steps.length === 0 ? <li className="text-sm text-muted">No steps.</li> : null}
            </ul>
            {worker ? (
              <div className="border-t border-line p-4">
                <AddStepForm taskId={task.id} />
              </div>
            ) : null}
          </Section>
          <Section title="History">
            <History rows={history} />
          </Section>
          <p className="text-sm">
            <Link className="link" href={`/projects/${project.id}/board`}>
              Open the project&apos;s board
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}
