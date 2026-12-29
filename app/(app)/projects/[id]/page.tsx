import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "@/components/history";
import { ProjectEditForm, SowUploadForm } from "@/components/client-forms";
import { AssignmentEditor, BookForm } from "@/components/staffing-forms";
import { DeliverableDoneButton, EditDeliverableForm, NewDeliverableForm, NewTaskForm } from "@/components/task-forms";
import { Due, Empty, Facts, FoldedSection, PageHeader, Progress, ProjectStatusBadge, Section, TaskStatusBadge } from "@/components/ui";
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
  // Free soonest first; the date is in the picker, because "why isn't Kemar in the list?" is the next question.
  const pickable = bookable
    .sort((a, b) => (a.freeFrom ?? "9999").localeCompare(b.freeFrom ?? "9999") || a.name.localeCompare(b.name))
    .map((p) => ({ id: p.id, name: `${p.name} · ${p.freeFrom === null ? "booked, no end date" : p.freeFrom === day ? "free now" : `free from ${formatDay(p.freeFrom)}`}` }));
  const now = team.filter((m) => m.current);
  const later = team.filter((m) => !m.current && m.startDate > day);
  const past = team.filter((m) => !m.current && m.startDate <= day);
  const member = (m: (typeof team)[number]) => (
    <li key={m.assignmentId} className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <Link className="link" href={`/people/${m.userId}`}>
          {m.name}
        </Link>
        <div className="text-sm text-muted">{m.title}</div>
        <div className="text-sm text-muted">{m.startDate > day ? `Starts ${formatDay(m.startDate)}` : m.endDate ? `${m.current ? "Until" : "Left"} ${formatDay(m.endDate)}` : "Until the project ends"}</div>
      </div>
      {staffer ? <AssignmentEditor id={m.assignmentId} person={m.name} startDate={m.startDate} endDate={m.endDate} /> : null}
    </li>
  );

  return (
    <>
      <PageHeader
        crumbs={[
          { href: "/organizations", label: "Clients and projects" },
          { href: `/organizations/${project.organizationId}`, label: project.organizationName },
        ]}
        kind="Project"
        title={project.name}
        subtitle={project.description}
        actions={
          <>
            {canManageClients(viewer) ? <ProjectEditForm project={project} managers={managerOptions} /> : null}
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

      <div className="grid items-start gap-x-6 lg:grid-cols-[1fr_20rem] lg:grid-rows-[auto_1fr]">
        {/* On a phone: what it is, what it delivers, then who is on it. */}
        <div className="lg:col-start-2">
          <Section title="About">
            <Facts
              className="p-4"
              items={[
                [
                  "Client",
                  <Link key="client" className="link" href={`/organizations/${project.organizationId}`}>
                    {project.organizationName}
                  </Link>,
                ],
                [
                  "Manager",
                  project.managerId ? (
                    <Link key="manager" className="link" href={`/people/${project.managerId}`}>
                      {project.managerName}
                    </Link>
                  ) : (
                    "None yet"
                  ),
                ],
                ["Status", <ProjectStatusBadge key="status" status={project.status} />],
                ["Starts", formatDay(project.startDate, true)],
                ["Ends", project.endDate ? formatDay(project.endDate, true) : "Open"],
              ]}
            />
            <div className="flex items-start justify-between gap-3 border-t border-line p-4 text-sm">
              <div className="min-w-0">
                <div className="text-muted">Statement of work</div>
                {sow ? (
                  <>
                    <a className="link break-words" href={`/api/sow/${sow.id}`}>
                      {sow.fileName}
                    </a>
                    <div className="text-xs text-muted">Uploaded {formatMoment(sow.createdAt)}</div>
                  </>
                ) : (
                  "Not uploaded yet"
                )}
              </div>
              {canManageClients(viewer) ? <SowUploadForm projectId={id} hasSow={Boolean(sow)} /> : null}
            </div>
          </Section>
        </div>

        <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <h2 className="h2">Deliverables</h2>
              {list.length ? <Progress done={progress.deliverablesDone} total={progress.deliverables} noun="deliverables" /> : null}
            </div>
            {planner ? <NewDeliverableForm projectId={id} people={onProject} /> : null}
          </div>
          {list.length === 0 ? (
            <div className="card mb-6">
              <Empty>{planner ? "Break the statement of work into deliverables: add one for each item in the contract." : "No deliverables yet."}</Empty>
            </div>
          ) : (
            <ol className="mb-6 space-y-4">
              {list.map((d) => {
                const done = d.state === "done";
                const timing = done && d.doneAt ? closedTiming(d.doneAt, d.dueAtClose) : null;
                const left = d.tasks.filter((t) => t.status !== "done").length;
                return (
                  <li key={d.id} id={`deliverable-${d.id}`} className="card scroll-mt-24 target:border-brand">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-4">
                      <div className="min-w-0 flex-1 basis-56">
                        <h3>{d.title}</h3>
                        <div className="mt-1 text-sm text-muted">
                          {done ? (
                            <>
                              <span className="badge badge-ok">Delivered</span> {formatMoment(d.doneAt)}
                              {timing === "late" ? ", late" : timing === "no_due" ? "" : ", on time"}
                            </>
                          ) : (
                            <>
                              <Due date={d.dueDate} today={day} label /> · Owner: {d.ownerName ?? "none yet"}
                              {left ? ` · ${left} ${left === 1 ? "task" : "tasks"} left` : ""}
                            </>
                          )}
                        </div>
                        {d.description ? <p className="mt-2 text-sm">{d.description}</p> : null}
                      </div>
                      {planner ? (
                        <div className="flex flex-wrap gap-2">
                          <EditDeliverableForm deliverable={d} people={onProject} />
                          {/* Only once its tasks are done: until then the action would refuse. */}
                          {done || left === 0 ? <DeliverableDoneButton id={d.id} done={done} /> : null}
                        </div>
                      ) : null}
                    </div>
                    <ul className="divide-y divide-line border-t border-line">
                      {d.tasks.map((t) => (
                        <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5">
                          <div className="min-w-0">
                            <Link className="link" href={`/tasks/${t.id}`}>
                              {t.title}
                            </Link>
                            <span className="text-sm text-muted"> · {t.assigneeName ?? "nobody yet"}</span>
                          </div>
                          <div className="flex items-center gap-3 text-sm">
                            <Due date={t.dueDate} closed={t.status === "done"} today={day} />
                            <TaskStatusBadge status={t.status} />
                          </div>
                        </li>
                      ))}
                      {planner && !done ? (
                        <li className="px-4 py-2.5">
                          <NewTaskForm deliverableId={d.id} deliverable={d.title} people={onProject} />
                        </li>
                      ) : d.tasks.length === 0 ? (
                        <li className="px-4 py-3 text-sm text-muted">No tasks yet.</li>
                      ) : null}
                    </ul>
                  </li>
                );
              })}
            </ol>
          )}
          <FoldedSection title="History">
            <History rows={history} />
          </FoldedSection>
        </div>

        <div className="lg:col-start-2">
          <Section title={`Team (${now.length + later.length})`} actions={staffer ? <BookForm projectId={id} people={pickable} from={day > project.startDate ? day : project.startDate} /> : null}>
            {now.length + later.length === 0 ? <Empty>{staffer ? "Nobody yet. Book the first person." : planner ? "Nobody yet. Use Find people to ask HR for someone." : "Nobody yet."}</Empty> : null}
            <ul className="divide-y divide-line">{[...now, ...later].map(member)}</ul>
            {past.length ? (
              <details className="border-t border-line">
                <summary className="px-4 py-3 text-sm font-semibold text-muted hover:text-brand">Was on it before ({past.length})</summary>
                <ul className="divide-y divide-line border-t border-line">{past.map(member)}</ul>
              </details>
            ) : null}
          </Section>
        </div>
      </div>
    </>
  );
}
