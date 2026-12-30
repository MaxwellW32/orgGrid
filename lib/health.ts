import type { ProjectStatus, TaskStatus } from "@/lib/constants";
import { addDays, daysBetween, formatDay, type Day } from "@/lib/dates";

// Is a project all right, and if not, what has to happen? Pure, so the report, the project page and the tests agree.
//
//   off_track    a deliverable is late, something is blocked, or the end date has passed with work open
//   attention    a task is late, or the project is missing something to run on: a manager, people or a plan
//   on_track     none of those
//   not_started  its start date is still ahead
//
// Counts and dates only: nothing is weighted or estimated.

export type Health = "off_track" | "attention" | "on_track" | "not_started";

/** Worst first: the order projects are listed in. */
export const HEALTH_ORDER: readonly Health[] = ["off_track", "attention", "on_track", "not_started"];

export const HEALTH_LABEL: Record<Health, string> = { off_track: "Off track", attention: "Needs attention", on_track: "On track", not_started: "Not started" };

/** "2 off track", "1 needs attention". */
export const healthCount = (health: Health, n: number): string => `${n} ${health === "attention" && n !== 1 ? "need attention" : HEALTH_LABEL[health].toLowerCase()}`;

type Task = { id: string; title: string; dueDate: Day | null; status: TaskStatus; blockedReason: string | null; assigneeName: string | null };

export type HealthInput = {
  project: { id: string; status: ProjectStatus; startDate: Day; endDate: Day | null; managerId: string | null };
  /** People booked on it now or later. */
  teamSize: number;
  deliverables: { id: string; title: string; dueDate: Day | null; ownerName: string | null; state: "open" | "done"; tasks: (Task & { subtasks: Task[] })[] }[];
  today: Day;
};

/** One thing to do, worded as the thing to do, with why and who has it. */
export type Todo = { key: string; what: string; /** The deliverable a task belongs to, and the task a subtask belongs to. */ where?: string; why: string; who: string | null; href: string };

export type ProjectHealth = {
  health: Health;
  /** What the bar shows: main tasks, and deliverables nobody has split into tasks yet. */
  work: { done: number; overdue: number; total: number };
  counts: { blocked: number; lateDeliverables: number; lateTasks: number };
  /** Most urgent first. */
  todo: Todo[];
  /** The next open deliverable that isn't late. */
  next: { title: string; dueDate: Day } | null;
};

/** How far ahead a task without a person, or a project without a team, is worth raising. */
const SOON_DAYS = 14;

export function healthOf({ project, teamSize, deliverables, today }: HealthInput): ProjectHealth {
  const late = (item: { dueDate: Day | null }) => item.dueDate !== null && item.dueDate < today;
  const open = deliverables.filter((d) => d.state === "open");
  const openTasks = open.flatMap((d) =>
    d.tasks
      .filter((t) => t.status !== "done")
      .map((t) => ({ ...t, deliverableId: d.id, where: d.title, subtasks: t.subtasks.filter((s) => s.status !== "done").map((s) => ({ ...s, deliverableId: d.id, where: `${t.title}, ${d.title}` })) })),
  );
  const everyOpenTask = openTasks.flatMap((t) => [t, ...t.subtasks]);

  const blocked = everyOpenTask.filter((t) => t.status === "blocked");
  const lateDeliverables = open.filter(late);
  // A late subtask of a late task is the same delay, so it is counted once.
  const lateTasks = openTasks.flatMap((t) => (late(t) ? [t] : t.subtasks.filter(late)));
  const ended = project.endDate !== null && project.endDate < today && (open.length > 0 || deliverables.length === 0);

  const taskHref = (id: string) => `/tasks/${id}`;
  const deliverableHref = (id: string) => `/projects/${project.id}#deliverable-${id}`;
  const wasDue = (day: Day) => `Was due ${formatDay(day)}, ${plural(daysBetween(day, today), "day")} ago.`;
  const byDue = <T extends { dueDate: Day | null }>(items: T[]) => [...items].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));

  const gaps: Todo[] = [];
  if (project.startDate <= addDays(today, SOON_DAYS)) {
    if (!project.managerId) gaps.push({ key: "manager", what: "Choose a manager", why: "Nobody is leading it yet.", who: "HR", href: `/projects/${project.id}` });
    if (teamSize === 0) gaps.push({ key: "team", what: "Put people on it", why: "Nobody is booked on it yet.", who: null, href: `/projects/${project.id}` });
    if (deliverables.length === 0) gaps.push({ key: "plan", what: "Break the statement of work into deliverables", why: "There is no plan to follow yet.", who: null, href: `/projects/${project.id}` });
  }

  const finished = (d: (typeof open)[number]) => d.tasks.length > 0 && d.tasks.every((t) => t.status === "done");
  const todo: Todo[] = [
    ...(ended ? [{ key: "end", what: "Agree a new end date", why: `It was due to end ${formatDay(project.endDate, true)} and there is still work open.`, who: null, href: `/projects/${project.id}` }] : []),
    ...byDue(blocked).map((t) => ({ key: `blocked-${t.id}`, what: `Unblock ${t.title}`, where: t.where, why: t.blockedReason ?? "No reason was given.", who: t.assigneeName, href: taskHref(t.id) })),
    ...byDue(open.filter((d) => finished(d))).map((d) => ({ key: `ready-${d.id}`, what: `Mark ${d.title} delivered`, why: `All its tasks are done.${late(d) ? ` ${wasDue(d.dueDate!)}` : ""}`, who: d.ownerName, href: deliverableHref(d.id) })),
    ...byDue(lateDeliverables.filter((d) => !finished(d))).map((d) => ({ key: `deliverable-${d.id}`, what: `Deliver ${d.title}`, why: `${wasDue(d.dueDate!)}${stillOpen(d.tasks)}`, who: d.ownerName, href: deliverableHref(d.id) })),
    // Tasks of a late deliverable are named in its line above.
    ...byDue(lateTasks.filter((t) => t.status !== "blocked" && !lateDeliverables.some((d) => d.id === t.deliverableId))).map((t) => ({
      key: `task-${t.id}`,
      what: `Finish ${t.title}`,
      where: t.where,
      why: wasDue(t.dueDate!),
      who: t.assigneeName,
      href: taskHref(t.id),
    })),
    ...gaps,
    ...byDue(everyOpenTask.filter((t) => t.assigneeName === null && t.dueDate !== null && t.dueDate >= today && t.dueDate <= addDays(today, SOON_DAYS))).map((t) => ({
      key: `nobody-${t.id}`,
      what: `Give ${t.title} to someone`,
      where: t.where,
      why: `Due ${formatDay(t.dueDate)}, and nobody has it yet.`,
      who: null,
      href: taskHref(t.id),
    })),
    ...(deliverables.length > 0 && open.length === 0 ? [{ key: "close", what: "Close the project", why: "Everything is delivered.", who: "HR", href: `/projects/${project.id}` }] : []),
  ];

  const units = deliverables.flatMap((d) => (d.tasks.length ? d.tasks.map((t) => ({ done: d.state === "done" || t.status === "done", late: late(t) || t.subtasks.some((s) => s.status !== "done" && late(s)) })) : [{ done: d.state === "done", late: late(d) }]));
  const next = byDue(open.filter((d) => d.dueDate !== null && !late(d)))[0];
  const started = project.status !== "planned" && project.startDate <= today;
  const health: Health = ended || lateDeliverables.length || blocked.length ? "off_track" : lateTasks.length || gaps.length ? "attention" : started ? "on_track" : "not_started";
  return {
    health,
    work: { done: units.filter((u) => u.done).length, overdue: units.filter((u) => !u.done && u.late).length, total: units.length },
    counts: { blocked: blocked.length, lateDeliverables: lateDeliverables.length, lateTasks: lateTasks.length },
    todo,
    next: next ? { title: next.title, dueDate: next.dueDate! } : null,
  };
}

/** "3 days", "1 day". */
export function plural(n: number, one: string): string {
  return `${n} ${n === 1 ? one : `${one}s`}`;
}

/** " Still open: Build (Simone Daley) and 2 more." */
function stillOpen(tasks: Task[]): string {
  const left = tasks.filter((t) => t.status !== "done");
  if (left.length === 0) return " It has no tasks yet.";
  const named = left.slice(0, 2).map((t) => `${t.title} (${t.assigneeName ?? "nobody yet"})`);
  return ` Still open: ${named.join(", ")}${left.length > 2 ? ` and ${left.length - 2} more` : ""}.`;
}

/** "2 deliverables late, 1 task blocked": what is wrong, in numbers. Empty when nothing is. */
export function troubles({ counts }: Pick<ProjectHealth, "counts">): string {
  return [
    counts.lateDeliverables ? `${plural(counts.lateDeliverables, "deliverable")} late` : "",
    counts.blocked ? `${plural(counts.blocked, "task")} blocked` : "",
    counts.lateTasks ? `${plural(counts.lateTasks, "task")} late` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/** The first thing the report says: is everything okay? */
export function verdict(healths: Health[]): string {
  const total = healths.length;
  const off = healths.filter((h) => h === "off_track").length;
  const attention = healths.filter((h) => h === "attention").length;
  if (total === 0) return "No running projects.";
  if (off + attention === 0) return total === 1 ? "The one running project is okay." : `All ${total} projects are okay.`;
  if (total === 1) return off ? "The one running project is off track." : "The one running project needs attention.";
  const need = (n: number) => (n === 1 ? "needs" : "need");
  if (off === 0) return `${attention} of ${total} projects ${need(attention)} attention. Nothing is off track.`;
  return `${off} of ${total} projects ${off === 1 ? "is" : "are"} off track${attention ? `, and ${attention} more ${need(attention)} attention` : ""}.`;
}

/** Worst first, then whichever has most late, then by name. */
export function worstFirst<T extends { name: string; health: ProjectHealth }>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) => HEALTH_ORDER.indexOf(a.health.health) - HEALTH_ORDER.indexOf(b.health.health) || b.health.counts.lateDeliverables - a.health.counts.lateDeliverables || b.health.work.overdue - a.health.work.overdue || a.name.localeCompare(b.name),
  );
}
