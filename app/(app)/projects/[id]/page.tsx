import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "@/components/history";
import { ProjectEditForm, SowUploadForm } from "@/components/client-forms";
import { AssignmentEditor, BookForm } from "@/components/staffing-forms";
import { DeliverableDoneButton, EditDeliverableForm, NewDeliverableForm, NewTaskForm } from "@/components/task-forms";
import { Due, Empty, PageHeader, Progress, ProjectStatusBadge, Section, TaskStatusBadge } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { formatDay, formatMoment, today } from "@/lib/dates";
import { closedTiming } from "@/lib/delivery";
import { historyOfProject } from "@/lib/dal/audit";
import { deliverablesOf } from "@/lib/dal/delivery";
import { listPeople } from "@/lib/dal/people";
import { currentSow, loadProject, managers, projectProgress, projectTeam } from "@/lib/dal/projects";
import { canManageClients, canPlanProject, canRequestStaff, canStaff } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  const loaded = await loadProject(viewer, id).catch((error) => {
    if (error instanceof GuardError) notFound();
    throw error;
  });
  const { project, access } = loaded;
  const day = today();
  const [teamMap, progressMap, list, sow, history] = await Promise.all([projectTeam([id]), projectProgress([id]), deliverablesOf([id]), currentSow(id), historyOfProject(id, 60)]);
  const team = teamMap.get(id) ?? [];
  const progress = progressMap.get(id)!;
  const planner = canPlanProject(viewer, access);
  const staffer = canStaff(viewer);
  const onProject = [
    ...(project.managerId && project.managerName ? [{ id: project.managerId, name: `${project.managerName} (manager)` }] : []),
    ...[...new Map(team.filter((m) => m.endDate === null || m.endDate >= day).map((m) => [m.userId, { id: m.userId, name: m.name }])).values()],
  ];
  const [bookable, managerOptions] = staffer ? await Promise.all([listPeople({ role: "staff" }), managers()]) : [[], []];

  return (
    <>
      <PageHeader
        back={{ href: `/organizations/${project.organizationId}`, label: project.organizationName }}
        title={project.name}
        subtitle={
          <>
            Manager: {project.managerName ?? "none yet"} · {formatDay(project.startDate)} – {project.endDate ? formatDay(project.endDate) : "open"} ·{" "}
            <ProjectStatusBadge status={project.status} />
          </>
        }
        actions={
          <>
            <Link className="btn" href={`/projects/${id}/board`}>
              Task board
            </Link>
            {canRequestStaff(viewer, access) ? (
              <Link className="btn btn-primary" href={`/find?project=${id}`}>
                Find people
              </Link>
            ) : null}
          </>
        }
      />
      {project.description ? <p className="mb-5 max-w-3xl text-sm">{project.description}</p> : null}

      <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <div>
          <Section
            title={
              <span className="flex flex-wrap items-center gap-3">
                Deliverables (the SOW checklist) <Progress done={progress.deliverablesDone} total={progress.deliverables} />
              </span>
            }
            actions={planner ? <NewDeliverableForm projectId={id} people={onProject} /> : null}
          >
            {list.length === 0 ? (
              <Empty>{planner ? "Break the SOW into deliverables: add one per item in the contract." : "No deliverables yet."}</Empty>
            ) : (
              <ol className="divide-y divide-line">
                {list.map((d) => {
                  const done = d.state === "done";
                  const timing = done && d.doneAt ? closedTiming(d.doneAt, d.dueAtClose) : null;
                  return (
                    <li key={d.id} id={`deliverable-${d.id}`} className="scroll-mt-4 px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`badge ${done ? "badge-ok" : "badge-muted"}`}>{done ? "Delivered" : "Open"}</span>
                            <span className="font-bold">{d.title}</span>
                          </div>
                          <div className="mt-0.5 text-sm text-muted">
                            Owner: {d.ownerName ?? "none"} · Due: <Due date={d.dueDate} closed={done} today={day} />
                            {done && d.doneAt ? ` · delivered ${formatMoment(d.doneAt)}${timing === "late" ? " (late)" : timing === "no_due" ? "" : " (on time)"}` : ""}
                          </div>
                          {d.description ? <p className="mt-1 text-sm">{d.description}</p> : null}
                        </div>
                        {planner ? (
                          <div className="flex flex-wrap gap-2">
                            <EditDeliverableForm deliverable={d} people={onProject} />
                            <DeliverableDoneButton id={d.id} done={done} />
                          </div>
                        ) : null}
                      </div>
                      <ul className="mt-2 space-y-1 border-l-2 border-line pl-3">
                        {d.tasks.map((t) => (
                          <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span>
                              <Link className="link" href={`/tasks/${t.id}`}>
                                {t.title}
                              </Link>{" "}
                              <span className="text-muted">· {t.assigneeName ?? "Unassigned"}</span>
                            </span>
                            <span className="flex items-center gap-2 text-xs">
                              <Due date={t.dueDate} closed={t.status === "done"} today={day} />
                              <TaskStatusBadge status={t.status} />
                            </span>
                          </li>
                        ))}
                        {d.tasks.length === 0 ? <li className="text-xs text-muted">No tasks yet.</li> : null}
                      </ul>
                      {planner ? (
                        <div className="mt-1">
                          <NewTaskForm deliverableId={d.id} people={onProject} />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
          </Section>
          <Section title="History">
            <History rows={history} />
          </Section>
        </div>

        <div>
          <Section title="Statement of work">
            <div className="px-4 py-3 text-sm">
              {sow ? (
                <>
                  <a className="link" href={`/api/sow/${sow.id}`}>
                    {sow.fileName}
                  </a>
                  <div className="text-xs text-muted">
                    {(sow.size / 1024).toFixed(0)} KB · uploaded {formatMoment(sow.createdAt)}
                    {sow.uploadedBy ? ` by ${sow.uploadedBy}` : ""}
                  </div>
                </>
              ) : (
                <span className="text-muted">No SOW uploaded yet.</span>
              )}
            </div>
            {canManageClients(viewer) ? <SowUploadForm projectId={id} hasSow={Boolean(sow)} /> : null}
          </Section>

          <Section title={`Team (${team.filter((m) => m.current).length} now)`}>
            {team.length === 0 ? (
              <Empty>Nobody booked yet.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {team.map((m) => (
                  <li key={m.assignmentId} className="px-4 py-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link className="link" href={`/people/${m.userId}`}>
                        {m.name}
                      </Link>
                      {m.current ? <span className="badge badge-ok">On it now</span> : m.startDate > day ? <span className="badge badge-brand">Starts {formatDay(m.startDate)}</span> : <span className="badge badge-muted">Finished</span>}
                    </div>
                    <div className="text-xs text-muted">
                      {m.title} · {formatDay(m.startDate)} – {m.endDate ? formatDay(m.endDate) : "open"}
                    </div>
                    {staffer ? (
                      <div className="mt-1">
                        <AssignmentEditor id={m.assignmentId} startDate={m.startDate} endDate={m.endDate} />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {staffer ? (
              <div className="border-t border-line">
                <div className="px-4 pt-3 text-xs font-semibold text-muted uppercase">Book someone directly</div>
                <BookForm projectId={id} people={bookable.filter((p) => p.currentProjects.length === 0).map((p) => ({ id: p.id, name: p.name }))} from={day > project.startDate ? day : project.startDate} />
              </div>
            ) : null}
          </Section>

          {canManageClients(viewer) ? (
            <Section title="Project details">
              <ProjectEditForm project={project} managers={managerOptions} />
            </Section>
          ) : null}
        </div>
      </div>
    </>
  );
}
