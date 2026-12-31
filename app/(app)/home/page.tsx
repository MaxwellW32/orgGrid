import type { Metadata } from "next";
import Link from "next/link";
import { PlanWeek, WeekNav } from "@/components/plan";
import { UnpickButton } from "@/components/scope-picker";
import { StaffingHome } from "@/components/staffing-home";
import { TaskList } from "@/components/task-list";
import { Tour } from "@/components/tour";
import { Due, Empty, Kind, PageHeader, Progress, Section } from "@/components/ui";
import { addDays, formatDay, today, type Day } from "@/lib/dates";
import { deliverablesOf, tasksOfPerson } from "@/lib/dal/delivery";
import { weeklyPlan, weekFrom } from "@/lib/dal/plan";
import { openableProjects, projectProgress, projectTeam, visibleProjects } from "@/lib/dal/projects";
import { getScope, type ViewerScope } from "@/lib/dal/scope";
import type { Viewer } from "@/lib/permissions";
import { EVERYTHING, inScope, type Scope } from "@/lib/scope";
import { tourFor } from "@/lib/tour";
import { requireViewer, signInKey } from "@/lib/viewer";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const viewer = await requireViewer();
  const week = weekFrom((await searchParams).week);
  const scope = await getScope(viewer);
  return (
    <>
      <PageHeader
        pinActions={!scope.label}
        lead={
          scope.projectId ? (
            <UnpickButton to={{ clientId: scope.clientId, projectId: null }} label={`All of ${scope.clientName}`} />
          ) : scope.clientId ? (
            <UnpickButton to={EVERYTHING} label="All clients" />
          ) : undefined
        }
        kind={scope.projectName ? scope.clientName! : undefined}
        title={scope.projectName ?? scope.clientName ?? `Hello, ${viewer.name.split(" ")[0]}`}
        subtitle={formatDay(today(), true)}
        actions={
          <>
            {scope.label ? (
              <Link className="btn" href={scope.projectId ? `/projects/${scope.projectId}` : `/organizations/${scope.clientId}`}>
                {scope.projectId ? "Open project" : "Client details"}
              </Link>
            ) : null}
            <Tour key={viewer.userId} userId={viewer.userId} signIn={await signInKey()} steps={tourFor(viewer)} />
          </>
        }
      />
      {viewer.role === "manager" ? <ManagerHome viewer={viewer} week={week} scope={scope} /> : null}
      {viewer.role === "staff" ? <StaffHome viewer={viewer} /> : null}
      {viewer.role === "hr" || viewer.role === "admin" ? (
        <div className="admin-home">
          <StaffingHome viewer={viewer} scope={scope} />
        </div>
      ) : null}
    </>
  );
}

/** Everyone's week, or a manager's own team's: whoever needs attention first, the rest a click away. */
async function WeekSection({ viewer, week, managerId, scope }: { viewer: Viewer; week: Day; managerId?: string; scope: Scope }) {
  const [plan, canOpen] = await Promise.all([weeklyPlan({ start: week, managerId, scope }), openableProjects(viewer)]);
  const planHref = (extra: Record<string, string>) => `/plan?${new URLSearchParams({ ...(managerId ? { manager: managerId } : {}), ...extra })}`;
  return (
    <Section
      title={managerId ? "Your team's week" : "The week"}
      actions={
        <Link className="link" href={planHref({ view: "full" })}>
          Full schedule
        </Link>
      }
    >
      <WeekNav start={week} thisWeek={plan.thisWeek} hrefFor={(w) => `/home?week=${w}`} />
      <PlanWeek rows={plan.rows} canOpen={canOpen} limit={12} moreHref={planHref({ week })} />
    </Section>
  );
}

/** Deliverables front and centre: what has to be delivered, by whom, by when. */
async function ManagerHome({ viewer, week, scope }: { viewer: Viewer; week: Day; scope: ViewerScope }) {
  const projects = (await visibleProjects(viewer)).filter((p) => p.managerId === viewer.userId && inScope(scope)(p));
  const ids = projects.map((p) => p.id);
  const [progress, team, open] = await Promise.all([projectProgress(ids), projectTeam(ids), deliverablesOf(ids, { openOnly: true })]);
  const day = today();
  if (projects.length === 0) {
    return (
      <Section title="Your projects">
        <Empty>{scope.label ? `You don't lead ${scope.projectName ?? `a project for ${scope.clientName}`}.` : "You aren't managing a project yet. HR assigns managers to projects."}</Empty>
      </Section>
    );
  }
  return (
    <>
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        {projects.map((p) => {
          const pr = progress.get(p.id)!;
          const members = (team.get(p.id) ?? []).filter((m) => m.current || m.startDate > day);
          return (
            <section key={p.id} className="card card-pad">
              <Kind>
                Client:{" "}
                <Link className="hover:text-brand hover:underline" href={`/organizations/${p.organizationId}`}>
                  {p.organizationName}
                </Link>
              </Kind>
              <h2 className="h2">
                <Link href={`/projects/${p.id}`} className="hover:text-brand hover:underline">
                  {p.name}
                </Link>
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Progress done={pr.deliverablesDone} total={pr.deliverables} noun="deliverables" />
                {pr.overdueTasks ? <span className="badge badge-danger">{pr.overdueTasks} overdue {pr.overdueTasks === 1 ? "task" : "tasks"}</span> : null}
              </div>
              <div className="mt-3 text-sm">
                {members.length ? (
                  <>
                    <span className="text-muted">Team:</span> {members.map((m) => m.name).join(", ")}
                  </>
                ) : (
                  <>
                    <span className="text-muted">Nobody on the team yet.</span>{" "}
                    <Link className="link" href={`/find?project=${p.id}`}>
                      Find people
                    </Link>
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <Section title="What you need to deliver">
        {open.length === 0 ? (
          <Empty>
            Nothing open. Open a project above and break its statement of work into deliverables.
          </Empty>
        ) : (
          <table className="table table-stack">
            <thead>
              <tr>
                <th>Deliverable</th>
                <th>Project</th>
                <th>Owner</th>
                <th>Due</th>
                <th>Tasks</th>
              </tr>
            </thead>
            <tbody>
              {open.map((d) => (
                <tr key={d.id}>
                  <td>
                    <Link className="link" href={`/projects/${d.projectId}#deliverable-${d.id}`}>
                      {d.title}
                    </Link>
                  </td>
                  <td data-label="Project">{projects.find((p) => p.id === d.projectId)?.name}</td>
                  <td data-label="Owner">{d.ownerName ?? <span className="text-muted">No owner</span>}</td>
                  <td data-label="Due" className="whitespace-nowrap">
                    <Due date={d.dueDate} today={day} />
                  </td>
                  <td data-label="Tasks">
                    <Progress done={d.tasks.filter((t) => t.status === "done").length} total={d.tasks.length} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
      <WeekSection viewer={viewer} week={week} managerId={viewer.userId} scope={scope} />
    </>
  );
}

async function StaffHome({ viewer }: { viewer: Viewer }) {
  const day = today();
  const current = (await visibleProjects(viewer)).filter((p) => p.startDate <= addDays(day, 14));
  const [open, mine] = await Promise.all([deliverablesOf(current.map((p) => p.id), { openOnly: true }), tasksOfPerson(viewer.userId)]);
  return (
    <>
      <Section
        title="Your open tasks"
        actions={
          <Link className="link" href="/my-tasks">
            Open your board
          </Link>
        }
      >
        <TaskList tasks={mine} today={day} canOpen={() => true} empty="Nothing to do right now. Tasks appear here when a manager gives you one." />
      </Section>
      {current.length === 0 ? (
        <Section title="Your project">
          <div className="px-4 py-8 text-center text-sm text-muted">
            You&apos;re not on a project right now.{" "}
            <Link className="link" href={`/people/${viewer.userId}`}>
              Check your skills are up to date
            </Link>{" "}
            so managers can find you.
          </div>
        </Section>
      ) : null}
      {current.map((p) => {
        const list = open.filter((d) => d.projectId === p.id);
        return (
          <Section
            key={p.id}
            title={
              <>
                <Kind>
                  <span className="font-sans font-normal">Client: {p.organizationName}</span>
                </Kind>
                <Link className="hover:text-brand hover:underline" href={`/projects/${p.id}`}>
                  {p.name}
                </Link>
              </>
            }
            actions={<span className="text-sm text-muted">Manager: {p.managerName ?? "none yet"}</span>}
          >
            {list.length === 0 ? (
              <Empty>No open deliverables.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {list.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3">
                    <Link className="link" href={`/projects/${p.id}#deliverable-${d.id}`}>
                      {d.title}
                    </Link>
                    <span className="flex items-center gap-4 text-sm text-muted">
                      {d.ownerId === viewer.userId ? <span className="badge badge-brand">You own this</span> : (d.ownerName ?? "No owner")}
                      <Due date={d.dueDate} today={day} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        );
      })}
    </>
  );
}
