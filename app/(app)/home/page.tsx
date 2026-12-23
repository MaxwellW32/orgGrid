import type { Metadata } from "next";
import Link from "next/link";
import { ApproveDecline } from "@/components/staffing-forms";
import { TaskList } from "@/components/task-list";
import { Due, Empty, PageHeader, Progress, Section, Stat } from "@/components/ui";
import { PlanGrid } from "@/components/plan-grid";
import { addDays, formatDay, today } from "@/lib/dates";
import { deliverablesOf, tasksOfPerson } from "@/lib/dal/delivery";
import { listPeople } from "@/lib/dal/people";
import { weeklyPlan } from "@/lib/dal/plan";
import { projectProgress, projectTeam, visibleProjects } from "@/lib/dal/projects";
import { listRequests } from "@/lib/dal/requests";
import type { Viewer } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const viewer = await requireViewer();
  const first = viewer.name.split(" ")[0];
  return (
    <>
      <PageHeader title={`Hello, ${first}`} subtitle={formatDay(today(), true)} />
      {viewer.role === "manager" ? <ManagerHome viewer={viewer} /> : null}
      {viewer.role === "staff" ? <StaffHome viewer={viewer} /> : null}
      {viewer.role === "hr" ? <HrHome viewer={viewer} /> : null}
      {viewer.role === "admin" ? <AdminHome viewer={viewer} /> : null}
    </>
  );
}

/** Deliverables front and centre: what has to be delivered, by whom, by when. */
async function ManagerHome({ viewer }: { viewer: Viewer }) {
  const projects = (await visibleProjects(viewer)).filter((p) => p.managerId === viewer.userId);
  const ids = projects.map((p) => p.id);
  const [progress, team, open] = await Promise.all([projectProgress(ids), projectTeam(ids), deliverablesOf(ids, { openOnly: true })]);
  const day = today();
  return (
    <>
      <Section title="What you need to deliver">
        {open.length === 0 ? (
          <Empty>Nothing open. Break a project&apos;s SOW into deliverables from its page.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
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
                    <td>{projects.find((p) => p.id === d.projectId)?.name}</td>
                    <td>{d.ownerName ?? <span className="text-muted">No owner</span>}</td>
                    <td>
                      <Due date={d.dueDate} today={day} />
                    </td>
                    <td>
                      <Progress done={d.tasks.filter((t) => t.status === "done").length} total={d.tasks.length} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        {projects.map((p) => {
          const pr = progress.get(p.id)!;
          const members = (team.get(p.id) ?? []).filter((m) => m.current || m.startDate > day);
          return (
            <section key={p.id} className="card card-pad">
              <div className="text-xs font-semibold text-muted uppercase">{p.organizationName}</div>
              <Link href={`/projects/${p.id}`} className="text-lg font-bold hover:underline">
                {p.name}
              </Link>
              <div className="mt-2">
                <Progress done={pr.deliverablesDone} total={pr.deliverables} />
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-sm">
                {pr.overdueTasks ? <span className="badge badge-danger">{pr.overdueTasks} overdue tasks</span> : <span className="badge badge-ok">Nothing overdue</span>}
              </div>
              <div className="mt-3 text-sm">
                <span className="font-semibold">Team: </span>
                {members.length ? members.map((m) => m.name).join(", ") : <span className="text-muted">nobody yet. </span>}
                {members.length === 0 ? (
                  <Link className="link" href={`/find?project=${p.id}`}>
                    Find people
                  </Link>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
      {projects.length === 0 ? <Empty>You aren&apos;t managing a project yet. HR assigns managers to projects.</Empty> : null}
    </>
  );
}

async function StaffHome({ viewer }: { viewer: Viewer }) {
  const projects = await visibleProjects(viewer);
  const day = today();
  const current = projects.filter((p) => p.startDate <= addDays(day, 14));
  const [open, mine] = await Promise.all([deliverablesOf(current.map((p) => p.id), { openOnly: true }), tasksOfPerson(viewer.userId)]);
  return (
    <>
      {current.length === 0 ? (
        <Section title="Your project">
          <Empty>You&apos;re not on a project right now.</Empty>
        </Section>
      ) : (
        current.map((p) => (
          <Section
            key={p.id}
            title={
              <>
                {p.organizationName} · <Link className="hover:underline" href={`/projects/${p.id}`}>{p.name}</Link>
              </>
            }
            actions={<span className="text-sm text-muted">Manager: {p.managerName ?? "—"}</span>}
          >
            {open.filter((d) => d.projectId === p.id).length === 0 ? (
              <Empty>No open deliverables.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {open
                  .filter((d) => d.projectId === p.id)
                  .map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
                      <Link className="link" href={`/projects/${p.id}#deliverable-${d.id}`}>
                        {d.title}
                      </Link>
                      <span className="flex items-center gap-3 text-muted">
                        {d.ownerId === viewer.userId ? <span className="badge badge-brand">You own this</span> : d.ownerName}
                        <Due date={d.dueDate} today={day} />
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </Section>
        ))
      )}
      <Section title="Your open tasks" actions={<Link className="link text-sm" href="/my-tasks">Open your board</Link>}>
        <TaskList tasks={mine} today={day} showProject />
      </Section>
    </>
  );
}

async function HrHome({ viewer }: { viewer: Viewer }) {
  const [pending, bench, ending] = await Promise.all([listRequests(viewer, ["pending"]), benchPeople(), endingSoon()]);
  return (
    <>
      <Section title={`Requests waiting for you (${pending.length})`} actions={<Link className="link text-sm" href="/requests">All requests</Link>}>
        {pending.length === 0 ? (
          <Empty>No requests waiting.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {pending.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="text-sm">
                  <div>
                    <strong>{r.requestedByName}</strong> asks for{" "}
                    <Link className="link" href={`/people/${r.userId}`}>
                      {r.personName}
                    </Link>{" "}
                    on{" "}
                    <Link className="link" href={`/projects/${r.projectId}`}>
                      {r.projectName}
                    </Link>{" "}
                    ({r.organizationName})
                  </div>
                  <div className="text-muted">
                    From {formatDay(r.startDate)} {r.endDate ? `to ${formatDay(r.endDate)}` : "until the project ends"}
                    {r.note ? ` · “${r.note}”` : ""}
                  </div>
                </div>
                <ApproveDecline requestId={r.id} />
              </li>
            ))}
          </ul>
        )}
      </Section>
      <BenchAndEnding bench={bench} ending={ending} />
    </>
  );
}

async function AdminHome({ viewer }: { viewer: Viewer }) {
  const [people, pending, plan, ending] = await Promise.all([listPeople(), listRequests(viewer, ["pending"]), weeklyPlan({ weeksBack: 1, weeks: 6 }), endingSoon()]);
  const workers = people.filter((p) => p.role === "staff");
  const bench = workers.filter((p) => p.currentProjects.length === 0);
  const overdue = plan.rows.filter((r) => r.cells.find((c) => c.weekStart === plan.thisWeek)?.state === "overdue").length;
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="People" value={people.length} />
        <Stat label="On the bench" value={bench.length} tone={bench.length ? "free" : undefined} />
        <Stat label="Overdue this week" value={overdue} tone={overdue ? "danger" : "ok"} />
        <Stat label="Requests waiting" value={pending.length} tone={pending.length ? "warn" : undefined} />
      </div>
      <Section title="This week and the next few" actions={<Link className="link text-sm" href="/plan">Full weekly plan</Link>}>
        <PlanGrid weeks={plan.weeks} rows={plan.rows} thisWeek={plan.thisWeek} />
      </Section>
      <BenchAndEnding bench={bench} ending={ending} />
    </>
  );
}

async function benchPeople() {
  return (await listPeople({ role: "staff", availability: "free" })).slice(0, 50);
}

async function endingSoon() {
  const day = today();
  const people = await listPeople();
  return people
    .flatMap((p) => p.currentProjects.filter((b) => b.end !== null && b.end <= addDays(day, 14)).map((b) => ({ person: p, booking: b })))
    .sort((a, b) => a.booking.end!.localeCompare(b.booking.end!));
}

function BenchAndEnding({ bench, ending }: { bench: Awaited<ReturnType<typeof benchPeople>>; ending: Awaited<ReturnType<typeof endingSoon>> }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title={`On the bench (${bench.length})`} actions={<Link className="link text-sm" href="/people?availability=free">See all</Link>}>
        {bench.length === 0 ? (
          <Empty>Everyone is on a project.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {bench.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
                <Link className="link" href={`/people/${p.id}`}>
                  {p.name}
                </Link>
                <span className="truncate text-muted">{p.skills.slice(0, 3).map((s) => s.name).join(", ") || p.title}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Bookings ending in the next two weeks">
        {ending.length === 0 ? (
          <Empty>None.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {ending.map(({ person, booking }) => (
              <li key={`${person.id}-${booking.projectId}`} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
                <span>
                  <Link className="link" href={`/people/${person.id}`}>
                    {person.name}
                  </Link>{" "}
                  · {booking.projectName}
                </span>
                <span className="text-muted">ends {formatDay(booking.end)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
