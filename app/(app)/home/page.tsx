import type { Metadata } from "next";
import Link from "next/link";
import { PlanWeek, WeekNav } from "@/components/plan";
import { RequestList } from "@/components/request-list";
import { TaskList } from "@/components/task-list";
import { Due, Empty, Kind, NameList, PageHeader, Progress, Section, StatList } from "@/components/ui";
import { addDays, formatDay, today, type Day } from "@/lib/dates";
import { deliverablesOf, tasksOfPerson } from "@/lib/dal/delivery";
import { listPeople } from "@/lib/dal/people";
import { weeklyPlan, weekFrom } from "@/lib/dal/plan";
import { openableProjects, projectProgress, projectTeam, visibleProjects } from "@/lib/dal/projects";
import { listRequests } from "@/lib/dal/requests";
import type { Viewer } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const viewer = await requireViewer();
  const week = weekFrom((await searchParams).week);
  return (
    <>
      <div className="peak-backdrop" aria-hidden />
      <PageHeader title={`Hello, ${viewer.name.split(" ")[0]}`} subtitle={formatDay(today(), true)} />
      {viewer.role === "manager" ? <ManagerHome viewer={viewer} week={week} /> : null}
      {viewer.role === "staff" ? <StaffHome viewer={viewer} /> : null}
      {viewer.role === "hr" || viewer.role === "admin" ? <StaffingHome viewer={viewer} week={week} /> : null}
    </>
  );
}

/** Everyone's week, or a manager's own team's: whoever needs attention first, the rest a click away. */
async function WeekSection({ viewer, week, managerId }: { viewer: Viewer; week: Day; managerId?: string }) {
  const [plan, canOpen] = await Promise.all([weeklyPlan({ start: week, managerId }), openableProjects(viewer)]);
  const planHref = (extra: Record<string, string>) => `/plan?${new URLSearchParams({ ...(managerId ? { manager: managerId } : {}), ...extra })}`;
  return (
    <Section
      title={managerId ? "Your team's week" : "The week"}
      actions={
        <Link className="link" href={planHref({ view: "full" })}>
          Full plan
        </Link>
      }
    >
      <WeekNav start={week} thisWeek={plan.thisWeek} hrefFor={(w) => `/home?week=${w}`} />
      <PlanWeek rows={plan.rows} canOpen={canOpen} limit={12} moreHref={planHref({ week })} />
    </Section>
  );
}

/** Deliverables front and centre: what has to be delivered, by whom, by when. */
async function ManagerHome({ viewer, week }: { viewer: Viewer; week: Day }) {
  const projects = (await visibleProjects(viewer)).filter((p) => p.managerId === viewer.userId);
  const ids = projects.map((p) => p.id);
  const [progress, team, open] = await Promise.all([projectProgress(ids), projectTeam(ids), deliverablesOf(ids, { openOnly: true })]);
  const day = today();
  if (projects.length === 0) {
    return (
      <Section title="Your projects">
        <Empty>You aren&apos;t managing a project yet. HR assigns managers to projects.</Empty>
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
      <WeekSection viewer={viewer} week={week} managerId={viewer.userId} />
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

/** HR and admins: four numbers that open the people behind them, the requests to decide, then everyone's week. */
async function StaffingHome({ viewer, week }: { viewer: Viewer; week: Day }) {
  const day = today();
  const soon = addDays(day, 14);
  const [people, pending, now] = await Promise.all([listPeople(), listRequests(viewer, ["pending"]), weeklyPlan()]);
  const bench = people.filter((p) => p.role === "staff" && p.currentProjects.length === 0);
  const overdue = now.rows.filter((r) => r.cells[0]!.state === "overdue");
  const ending = people
    .flatMap((p) => p.currentProjects.flatMap((b) => (p.role === "staff" && b.end !== null && b.end <= soon ? [{ person: p, project: b.projectName, end: b.end }] : [])))
    .sort((a, b) => a.end.localeCompare(b.end));
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatList label="On the bench" value={bench.length} title={`On the bench (${bench.length})`}>
          <NameList
            empty="Everyone is on a project."
            rows={bench.map((p) => ({ key: p.id, href: `/people/${p.id}`, name: p.name, note: p.title, fact: <span className="text-muted">{p.skills.slice(0, 2).map((s) => s.name).join(", ")}</span> }))}
          />
        </StatList>
        <StatList label="Requests waiting" value={pending.length} tone={pending.length ? "warn" : undefined} title={`Requests waiting (${pending.length})`}>
          <NameList
            empty="No requests waiting."
            rows={pending.map((r) => ({ key: r.id, href: `/people/${r.userId}`, name: r.personName, note: `For ${r.projectName} · ${r.organizationName}`, fact: <span className="text-muted">{r.requestedByName}</span> }))}
          />
          <p className="mt-5">
            <Link className="btn" href="/requests">
              Go to requests
            </Link>
          </p>
        </StatList>
        <StatList label="Overdue this week" value={overdue.length} tone={overdue.length ? "danger" : "ok"} title={`Overdue this week (${overdue.length})`}>
          <NameList
            empty="Nobody has anything overdue."
            rows={overdue.map((r) => {
              const late = r.cells[0]!.tasks.filter((t) => t.state === "overdue");
              return { key: r.person.id, href: `/people/${r.person.id}`, name: r.person.name, note: late.map((t) => t.title).join(", "), fact: <span className="font-semibold text-danger">Since {formatDay(late[0]?.dueDate)}</span> };
            })}
          />
        </StatList>
        <StatList label="Free within two weeks" value={ending.length} title={`Bookings ending by ${formatDay(soon)}`}>
          <NameList
            empty="No bookings end in the next two weeks."
            rows={ending.map((e) => ({ key: `${e.person.id}-${e.project}`, href: `/people/${e.person.id}`, name: e.person.name, note: e.project, fact: <span className="text-muted">Ends {formatDay(e.end)}</span> }))}
          />
        </StatList>
      </div>
      {pending.length ? (
        <Section title="Requests to decide" actions={<Link className="link" href="/requests">All requests</Link>}>
          <RequestList rows={pending.slice(0, 5)} viewer={viewer} canOpen={() => true} />
        </Section>
      ) : null}
      <WeekSection viewer={viewer} week={week} />
    </>
  );
}
