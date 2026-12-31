import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "@/components/history";
import { SuggestSubtasks } from "@/components/setup/subtasks";
import { CommentForm, EditTaskForm, NewSubtaskForm } from "@/components/task-forms";
import { StatusMenu } from "@/components/status-menu";
import { TaskTree, WITH_PERSON } from "@/components/task-list";
import { Due, Empty, Facts, FoldedSection, PageHeader, Section, TaskStatusBadge } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { aiOn } from "@/lib/ai/engine";
import { formatMoment, today } from "@/lib/dates";
import { closedTiming } from "@/lib/delivery";
import { historyOf } from "@/lib/dal/audit";
import { commentsOf, getTask, subtasksOf } from "@/lib/dal/delivery";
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
  const [subtasks, comments, history, team] = await Promise.all([subtasksOf(id), commentsOf(id), historyOf("task", id), projectTeam([project.id])]);
  const day = today();
  const worker = canWorkOnTask(viewer, access, task);
  const planner = canPlanProject(viewer, access);
  const people = [
    ...(project.managerId && project.managerName ? [{ id: project.managerId, name: `${project.managerName} (manager)` }] : []),
    ...[...new Map((team.get(project.id) ?? []).filter((m) => m.endDate === null || m.endDate >= day).map((m) => [m.userId, { id: m.userId, name: m.name }])).values()],
  ];
  const timing = task.closedAt ? closedTiming(task.closedAt, task.dueAtClose) : null;

  const left = subtasks.filter((s) => s.status !== "done").length;
  const noun = task.parentTaskId ? "subtask" : "task";
  const canSplit = worker && !task.parentTaskId && task.status !== "done";

  return (
    <>
      <PageHeader
        crumbs={[
          { href: `/organizations/${project.organizationId}`, label: project.organizationName },
          { href: `/projects/${project.id}`, label: project.name },
          { href: `/projects/${project.id}#deliverable-${task.deliverableId}`, label: task.deliverableTitle },
          ...(task.parentTaskId ? [{ href: `/tasks/${task.parentTaskId}`, label: task.parentTitle ?? "Task" }] : []),
        ]}
        kind={task.parentTaskId ? "Subtask" : "Task"}
        title={task.title}
        actions={
          <>
            <Link className="btn" href={`/projects/${project.id}/board`}>
              Task board
            </Link>
            {planner ? <EditTaskForm task={task} people={people} noun={noun} /> : null}
          </>
        }
      />
      <div className="grid items-start gap-x-6 lg:grid-cols-[1fr_20rem]">
        <div className="lg:order-last">
          <Section title="About">
            <Facts
              className="p-4"
              items={[
                ["Status", worker ? <StatusMenu key="status" taskId={task.id} status={task.status} title={task.title} openSubtasks={left} /> : <TaskStatusBadge key="status" status={task.status} />],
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
          </Section>
        </div>
        <div className="min-w-0">
          <Section title="Description">
            {task.description ? (
              <p className="p-4 break-words whitespace-pre-wrap">{task.description}</p>
            ) : (
              <div className="flex flex-wrap items-center gap-3 p-4 text-muted">
                No description yet.
                {planner ? <EditTaskForm task={task} people={people} noun={noun} describe /> : null}
              </div>
            )}
          </Section>
          {subtasks.length || canSplit ? (
            <Section
              title={subtasks.length ? `Subtasks (${subtasks.length - left} of ${subtasks.length} done)` : "Subtasks"}
              actions={canSplit ? <NewSubtaskForm task={task} people={planner ? people : undefined} /> : null}
            >
              {subtasks.length === 0 ? <Empty>Big task? Split it into subtasks, each with its own due date.</Empty> : null}
              {subtasks.length ? (
                <div className={`@container -mt-px ${WITH_PERSON}`}>
                  <TaskTree tasks={subtasks.map((s) => ({ ...s, subtasks: [] }))} today={day} canMove={(s) => canWorkOnTask(viewer, access, s)} />
                </div>
              ) : null}
              {canSplit && aiOn() ? <SuggestSubtasks taskId={task.id} /> : null}
              {left ? <p className="border-t border-line px-4 py-3 text-sm text-muted">This task can be marked done once {left === 1 ? "the open subtask is" : `the ${left} open subtasks are`}.</p> : null}
            </Section>
          ) : null}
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
