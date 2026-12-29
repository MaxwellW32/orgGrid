import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "@/components/history";
import { AddStepForm, CommentForm, EditTaskForm, StatusMenu, StepToggle } from "@/components/task-forms";
import { Due, Facts, FoldedSection, PageHeader, Section, TaskStatusBadge } from "@/components/ui";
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

  const stepsDone = steps.filter((s) => s.done).length;

  return (
    <>
      <PageHeader
        crumbs={[
          { href: `/organizations/${project.organizationId}`, label: project.organizationName },
          { href: `/projects/${project.id}`, label: project.name },
          { href: `/projects/${project.id}#deliverable-${task.deliverableId}`, label: task.deliverableTitle },
        ]}
        kind="Task"
        title={task.title}
        actions={
          <>
            <Link className="btn" href={`/projects/${project.id}/board`}>
              Task board
            </Link>
            {planner ? <EditTaskForm task={task} people={people} /> : null}
          </>
        }
      />
      <div className="grid items-start gap-x-6 lg:grid-cols-[1fr_20rem]">
        <div className="lg:order-last">
          <Section title="About">
            <Facts
              className="p-4"
              items={[
                ["Status", <TaskStatusBadge key="status" status={task.status} />],
                [
                  "Assignee",
                  task.assigneeId ? (
                    <Link key="assignee" className="link" href={`/people/${task.assigneeId}`}>
                      {task.assigneeName}
                    </Link>
                  ) : (
                    "Nobody yet"
                  ),
                ],
                ["Due", <Due key="due" date={task.dueDate} closed={task.status === "done"} today={day} />],
                ...(task.closedAt
                  ? ([["Done", `${formatMoment(task.closedAt)}${timing === "late" ? ", late" : timing === "no_due" ? "" : ", on time"}`]] as [string, string][])
                  : []),
              ]}
            />
            {task.status === "blocked" && task.blockedReason ? <p className="mx-4 mb-4 rounded bg-danger-soft px-3 py-2 text-sm text-danger">Blocked: {task.blockedReason}</p> : null}
            {worker ? (
              <div className="border-t border-line p-4">
                <div className="label">Change status</div>
                <StatusMenu key={task.status} taskId={task.id} status={task.status} title={task.title} />
              </div>
            ) : null}
          </Section>
        </div>
        <div className="min-w-0">
          {task.description ? (
            <Section title="Details">
              <p className="p-4 whitespace-pre-wrap">{task.description}</p>
            </Section>
          ) : null}
          <Section title={steps.length ? `Steps (${stepsDone} of ${steps.length} done)` : "Steps"}>
            {steps.length === 0 ? <p className="px-4 pt-4 text-sm text-muted">{worker ? "Break the task into steps you can tick off." : "No steps."}</p> : null}
            <ul className="space-y-1 px-4 pt-3 empty:hidden">
              {steps.map((s) => (
                <li key={s.id}>
                  <StepToggle id={s.id} label={s.label} done={s.done} disabled={!worker} />
                </li>
              ))}
            </ul>
            <div className="p-4">{worker ? <AddStepForm taskId={task.id} /> : null}</div>
          </Section>
          <Section title={comments.length ? `Comments (${comments.length})` : "Comments"}>
            {comments.length ? (
              <ol className="divide-y divide-line border-b border-line">
                {comments.map((c) => (
                  <li key={c.id} className="px-4 py-3">
                    <div className="text-sm text-muted">
                      <strong className="text-ink">{c.authorName ?? "Someone"}</strong> · {formatMoment(c.createdAt)}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                  </li>
                ))}
              </ol>
            ) : null}
            <CommentForm taskId={task.id} />
          </Section>
          <FoldedSection title="History">
            <History rows={history} />
          </FoldedSection>
        </div>
      </div>
    </>
  );
}
