import { ChevronRight, CircleCheck, CircleDashed, Clock, OctagonAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Kind, LinkIf, More } from "@/components/ui";
import { formatDay } from "@/lib/dates";
import type { ProjectRow } from "@/lib/dal/projects";
import { HEALTH_LABEL, healthCount, plural, troubles, type Health, type ProjectHealth, type Todo } from "@/lib/health";
import { cutOff } from "@/lib/lists";

// How projects are going (lib/health.ts decides). The verdict is always an icon and a word, never a colour alone.

export const HEALTH_LOOK: Record<Health, { icon: LucideIcon; badge: string }> = {
  off_track: { icon: OctagonAlert, badge: "badge-danger" },
  attention: { icon: Clock, badge: "badge-warn" },
  on_track: { icon: CircleCheck, badge: "badge-ok" },
  not_started: { icon: CircleDashed, badge: "badge-muted" },
};

/** `count` is for several projects at once: "2 off track". */
export function HealthBadge({ health, count }: { health: Health; count?: number }) {
  const { icon: Icon, badge } = HEALTH_LOOK[health];
  return (
    <span className={`badge ${badge}`}>
      <Icon aria-hidden size={14} />
      {count === undefined ? HEALTH_LABEL[health] : healthCount(health, count)}
    </span>
  );
}

const PARTS = [
  { key: "done", label: "Done", fill: "bg-brand" },
  { key: "overdue", label: "Late", fill: "bg-danger" },
  { key: "ahead", label: "Still to come", fill: "bg-glacier" },
] as const;

/** What the bar's colours mean; once above the bars. */
export function WorkLegend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-label="What the bars show">
      {PARTS.map((p) => (
        <li key={p.key} className="flex items-center gap-1.5">
          <span aria-hidden className={`size-2.5 rounded-sm ${p.fill}`} />
          {p.label}
        </li>
      ))}
    </ul>
  );
}

/** A project's tasks as one bar: done, late, still to come. The same facts are in words under it. */
export function WorkBar({ work }: { work: ProjectHealth["work"] }) {
  if (work.total === 0) return <span className="text-sm text-muted">No plan yet</span>;
  const size = { done: work.done, overdue: work.overdue, ahead: work.total - work.done - work.overdue };
  return (
    <div>
      <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded">
        {PARTS.map((p) => (size[p.key] ? <span key={p.key} title={`${p.label}: ${size[p.key]} of ${work.total}`} className={p.fill} style={{ flexGrow: size[p.key], flexBasis: 0 }} /> : null))}
      </div>
      <div className="mt-1 text-xs text-muted">
        {work.done} of {plural(work.total, "task")} done{work.overdue ? `, ${work.overdue} late` : ""}
      </div>
    </div>
  );
}

/** What has to happen, most urgent first. `here` is the page it stands on: something done there needs no link to it. */
export function TodoList({ items, here }: { items: Todo[]; here?: string }) {
  return (
    <ul className="divide-y divide-line text-sm">
      {items.map((t) => (
        <li key={t.key} className="flex items-baseline justify-between gap-x-6 py-2.5">
          <span className="min-w-0">
            <LinkIf ok={t.href !== here} href={t.href}>
              {t.what}
            </LinkIf>
            {t.where ? <span className="text-muted"> in {t.where}</span> : null}
            <span className="block text-muted">{t.why}</span>
          </span>
          {t.who ? <span className="shrink-0 text-right">{t.who}</span> : null}
        </li>
      ))}
    </ul>
  );
}

const SHOWN = 4;

/** On a project's page: is it on track, and what needs doing. */
export function HealthCard({ projectId, health }: { projectId: string; health: ProjectHealth }) {
  const here = `/projects/${projectId}`;
  const wrong = troubles(health);
  const next = health.next ? `Next: ${health.next.title}, due ${formatDay(health.next.dueDate)}.` : "";
  return (
    <section aria-label="Is it on track?" className="card mb-6">
      <div className="grid items-center gap-x-6 gap-y-3 px-4 py-3 sm:grid-cols-[1fr_16rem]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <HealthBadge health={health.health} />
          <span className="text-sm">{wrong ? <strong>{wrong}. </strong> : null}{next}</span>
        </div>
        <WorkBar work={health.work} />
      </div>
      {health.todo.length ? (
        <div className="border-t border-line px-4 pt-3 pb-1">
          <h2 className="text-base">What needs doing</h2>
          <TodoList items={health.todo.slice(0, SHOWN)} here={here} />
          {health.todo.length > SHOWN ? (
            <details className="border-t border-line">
              <summary className="py-2.5 text-sm font-semibold text-muted hover:text-brand">{health.todo.length - SHOWN} more</summary>
              <TodoList items={health.todo.slice(SHOWN)} here={here} />
            </details>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

const COLUMNS = "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-2 lg:grid-cols-[minmax(0,1.1fr)_8.5rem_13rem_minmax(0,1.2fr)]";

export type HealthRow = ProjectRow & { health: ProjectHealth };

const PROJECTS_SHOWN = 4;

/** Every client with its projects under it, the worst few when there are many. A project opens in place to what it needs, for whoever may open the project. */
export function ClientHealthList({ rows, canOpen, all = false }: { rows: HealthRow[]; canOpen: (projectId: string) => boolean; /** Every project, for one client's own report. */ all?: boolean }) {
  // `rows` come worst first, so a client stands where its worst project does.
  const clients = [...Map.groupBy(rows, (r) => r.organizationId).values()];
  const lines = (projects: HealthRow[]) => (
    <ul className="divide-y divide-line">
      {projects.map((p) => (
        <li key={p.id}>
          <ProjectLine project={p} open={canOpen(p.id)} />
        </li>
      ))}
    </ul>
  );
  const parts = clients.map((projects) => ({ projects, ...cutOff(projects, all ? Infinity : PROJECTS_SHOWN) }));
  return (
    <ul className="divide-y divide-line">
      {parts.map(({ projects, shown, rest }) => (
        <li key={projects[0]!.organizationId}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 bg-page px-4 py-2.5">
            <h3 className="text-base">
              <Link className="hover:text-brand hover:underline" href={`/organizations/${projects[0]!.organizationId}`}>
                {projects[0]!.organizationName}
              </Link>
            </h3>
            <span className="text-sm text-muted">{plural(projects.length, "project")}</span>
          </div>
          <div className="border-t border-line">{lines(shown)}</div>
          {rest.length ? <More label={plural(rest.length, "more project")}>{lines(rest)}</More> : null}
        </li>
      ))}
    </ul>
  );
}

function ProjectLine({ project: p, open }: { project: HealthRow; open: boolean }) {
  const { todo, next, health, work } = p.health;
  const face = (
    <div className={`min-w-0 flex-1 text-sm ${COLUMNS}`}>
      <div className="min-w-0">
        <div className="text-base font-semibold break-words">{p.name}</div>
        <div className="text-muted">{p.managerName ?? "No manager yet"}</div>
      </div>
      <div>
        <HealthBadge health={health} />
      </div>
      <div className="col-span-2 lg:col-span-1 lg:pt-1.5">
        <WorkBar work={work} />
      </div>
      <div className="col-span-2 min-w-0 lg:col-span-1">
        {troubles(p.health) ? <div className="font-semibold">{troubles(p.health)}</div> : null}
        {open && todo[0] ? (
          <div className="text-muted">
            {todo[0].what}
            {todo.length > 1 ? `, and ${todo.length - 1} more` : ""}
          </div>
        ) : next ? (
          <div className="text-muted">
            Next: {next.title}, {formatDay(next.dueDate)}
          </div>
        ) : null}
      </div>
    </div>
  );
  if (!open) return <div className="py-3 pr-4 pl-10">{face}</div>;
  return (
    <details className="group">
      <summary className="flex list-none items-start px-4 py-3 hover:bg-brand-soft [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden size={20} className="mt-0.5 mr-1 shrink-0 text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        {face}
      </summary>
      <div className="pr-4 pb-4 pl-10">
        {todo.length ? (
          <>
            <Kind>What needs doing</Kind>
            <TodoList items={todo} />
          </>
        ) : (
          <p className="pb-2 text-sm text-muted">Nothing needs doing beyond the plan.</p>
        )}
        <Link className="btn btn-sm mt-1" href={`/projects/${p.id}`}>
          Open project
        </Link>
      </div>
    </details>
  );
}
