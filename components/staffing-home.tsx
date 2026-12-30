import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { HealthBadge, WorkBar, type HealthRow } from "@/components/health";
import { RequestList } from "@/components/request-list";
import { PickClient } from "@/components/scope-picker";
import { Empty, More, Section } from "@/components/ui";
import { addDays, formatDay, today } from "@/lib/dates";
import { deliverablesOf } from "@/lib/dal/delivery";
import { runningProjectsHealth } from "@/lib/dal/health";
import { listOrganizations, openableProjects } from "@/lib/dal/projects";
import { listRequests } from "@/lib/dal/requests";
import type { ViewerScope } from "@/lib/dal/scope";
import { HEALTH_ORDER, plural, worstFirst } from "@/lib/health";
import { cutOff } from "@/lib/lists";
import type { Viewer } from "@/lib/permissions";

/** Every tile as tall as the tallest, whatever is in it. */
const CARDS = "grid sm:auto-rows-fr gap-3.5 p-4 sm:grid-cols-2 xl:grid-cols-4";
const CARD = "flex h-full w-full flex-col items-stretch gap-2.5 rounded-lg border border-line p-3.5 text-left hover:border-brand hover:bg-page";
const CLIENTS_SHOWN = 8;
const PROJECTS_SHOWN = 8;
const DECIDED_SHOWN = 4;
const DUE_SHOWN = 5;
const DUE_DAYS = 14;

/** HR and admins start with how every client is doing (or the picked one's projects), what waits for them and what is due. */
export async function StaffingHome({ viewer, scope }: { viewer: Viewer; scope: ViewerScope }) {
  const [projects, pending, decided, canOpen] = await Promise.all([
    runningProjectsHealth(scope),
    listRequests(viewer, ["pending"], scope),
    listRequests(viewer, ["approved", "declined", "withdrawn"], scope),
    openableProjects(viewer),
  ]);
  const { shown: latest, rest: earlier } = cutOff(decided, DECIDED_SHOWN);
  return (
    <>
      {scope.clientId ? <ProjectCards projects={projects} scope={scope} /> : <ClientCards projects={projects} />}
      <div className="grid items-start gap-x-6 xl:grid-cols-2">
        <Section title={`Waiting (${pending.length})`}>{pending.length ? <RequestList rows={pending} viewer={viewer} canOpen={canOpen} /> : <Empty>Nothing to decide.</Empty>}</Section>
        <DueNext projects={projects} scope={scope} />
      </div>
      <Section title={`Decided (${decided.length})`}>
        {decided.length ? <RequestList rows={latest} viewer={viewer} canOpen={canOpen} /> : <Empty>No decided requests yet.</Empty>}
        {earlier.length ? (
          <More label={`${earlier.length} earlier`}>
            <RequestList rows={earlier} viewer={viewer} canOpen={canOpen} />
          </More>
        ) : null}
      </Section>
    </>
  );
}

const CardTitle = ({ children }: { children: string }) => (
  <span className="flex items-start justify-between gap-2 font-heading font-semibold">
    <span className="min-w-0 break-words">{children}</span>
    <ChevronRight aria-hidden size={18} className="mt-0.5 shrink-0 text-muted" />
  </span>
);

/** The clients with the most trouble first. Pressing one picks it. */
async function ClientCards({ projects }: { projects: HealthRow[] }) {
  const clients = await listOrganizations();
  const sorted = worstFirst(projects);
  const place = (id: string) => sorted.findIndex((p) => p.organizationId === id) + 1 || Infinity;
  const shown = clients
    .map((c) => ({ ...c, place: place(c.id) }))
    .sort((a, b) => (a.place === b.place ? 0 : a.place - b.place))
    .slice(0, CLIENTS_SHOWN);
  return (
    <Section
      title={`Clients (${clients.length})`}
      actions={
        <Link className="link" href="/organizations">
          View all clients
        </Link>
      }
    >
      {shown.length === 0 ? <Empty>No clients yet. Add the first one under “View all clients”.</Empty> : null}
      <ul className={shown.length ? CARDS : "hidden"}>
        {shown.map((c) => {
          const theirs = projects.filter((p) => p.organizationId === c.id);
          return (
            <li key={c.id}>
              <PickClient clientId={c.id} className={CARD}>
                <CardTitle>{c.name}</CardTitle>
                <span className="text-sm text-muted">{theirs.length ? plural(theirs.length, "project") : "No running projects"}</span>
                <span className="flex flex-wrap gap-1.5">
                  {HEALTH_ORDER.map((health) => {
                    const count = theirs.filter((p) => p.health.health === health).length;
                    return count ? <HealthBadge key={health} health={health} count={count} /> : null;
                  })}
                </span>
              </PickClient>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function ProjectCards({ projects, scope }: { projects: HealthRow[]; scope: ViewerScope }) {
  return (
    <Section
      title={scope.projectId ? "Project" : `Projects (${projects.length})`}
      actions={
        projects.length > PROJECTS_SHOWN ? (
          <Link className="link" href="/projects">
            View all projects
          </Link>
        ) : null
      }
    >
      {projects.length === 0 ? (
        <Empty>
          {scope.clientName} has no running projects.{" "}
          <Link className="link" href={`/organizations/${scope.clientId}/new-project`}>
            Add one
          </Link>
        </Empty>
      ) : (
        <ul className={CARDS}>
          {worstFirst(projects).slice(0, PROJECTS_SHOWN).map((p) => (
            <li key={p.id}>
              <Link href={`/projects/${p.id}`} className={CARD}>
                <CardTitle>{p.name}</CardTitle>
                <span className="text-sm text-muted">{p.managerName ?? "No manager yet"}</span>
                <span>
                  <HealthBadge health={p.health.health} />
                </span>
                <WorkBar work={p.health.work} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Deliverables due in the next two weeks. The late ones are what makes a project off track above. */
async function DueNext({ projects, scope }: { projects: HealthRow[]; scope: ViewerScope }) {
  const day = today();
  const until = addDays(day, DUE_DAYS);
  const open = await deliverablesOf(
    projects.map((p) => p.id),
    { openOnly: true },
  );
  const due = open.filter((d) => d.dueDate && d.dueDate >= day && d.dueDate <= until);
  const of = new Map(projects.map((p) => [p.id, p]));
  const row = (d: (typeof due)[number]) => {
    const project = of.get(d.projectId)!;
    return (
      <li key={d.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
        <span className="min-w-0">
          <Link className="link" href={`/projects/${d.projectId}#deliverable-${d.id}`}>
            {d.title}
          </Link>
          <span className="block text-muted">{scope.clientId ? project.name : `${project.name} · ${project.organizationName}`}</span>
        </span>
        <span className="shrink-0">{formatDay(d.dueDate)}</span>
      </li>
    );
  };
  return (
    <Section title={`Due by ${formatDay(until)}`}>
      {due.length === 0 ? <Empty>Nothing is due in the next two weeks.</Empty> : null}
      <ul className="divide-y divide-line">{due.slice(0, DUE_SHOWN).map(row)}</ul>
      {due.length > DUE_SHOWN ? (
        <details className="border-t border-line">
          <summary className="px-4 py-3 text-sm font-semibold text-muted hover:text-brand">{due.length - DUE_SHOWN} more</summary>
          <ul className="divide-y divide-line border-t border-line">{due.slice(DUE_SHOWN).map(row)}</ul>
        </details>
      ) : null}
    </Section>
  );
}
