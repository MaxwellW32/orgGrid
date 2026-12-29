import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { assignments, deliverables, organizations, projects, tasks, users } from "@/db/schema";
import type { Role } from "@/lib/constants";
import { addDays, dayOf, today, weekStart, type Day } from "@/lib/dates";
import { closedTiming, trackRecord, type Timing, type TrackRecord } from "@/lib/delivery";

const parent = alias(tasks, "parent");

// Reports: each engineer's track record (on time against the due date a task had when it closed, so later edits
// never change it), and each project's deliverables done against due.

export type PersonReportRow = TrackRecord & {
  id: string;
  name: string;
  title: string | null;
  role: Role;
  overdueNow: number;
  openNow: number;
};

export async function peopleReport(since: Day | null): Promise<PersonReportRow[]> {
  const people = await db
    .select({ id: users.id, name: users.name, title: users.title, role: users.role })
    .from(users)
    .where(and(eq(users.active, true), inArray(users.role, ["staff", "manager"])))
    .orderBy(asc(users.name));
  const ids = people.map((p) => p.id);
  if (ids.length === 0) return [];
  const closed = await db
    .select({ assigneeId: tasks.assigneeId, closedAt: tasks.closedAt, dueAtClose: tasks.dueAtClose })
    .from(tasks)
    .where(
      and(
        inArray(tasks.assigneeId, ids),
        eq(tasks.status, "done"),
        isNotNull(tasks.closedAt),
        since ? gte(tasks.closedAt, sql`${since}::date`) : undefined,
      ),
    );
  const day = today();
  const open = await db
    .select({
      assigneeId: tasks.assigneeId,
      open: sql<number>`count(*)::int`,
      overdue: sql<number>`count(*) filter (where ${tasks.dueDate} < ${day})::int`,
    })
    .from(tasks)
    .where(and(inArray(tasks.assigneeId, ids), ne(tasks.status, "done")))
    .groupBy(tasks.assigneeId);
  return people.map((p) => {
    const mine = closed.filter((c) => c.assigneeId === p.id).map((c) => ({ closedAt: c.closedAt!, dueAtClose: c.dueAtClose }));
    const o = open.find((r) => r.assigneeId === p.id);
    return { ...p, ...trackRecord(mine), openNow: o?.open ?? 0, overdueNow: o?.overdue ?? 0 };
  });
}

export type DeliveredItem = {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  deliverableTitle: string;
  parentTitle: string | null;
  closedAt: Date;
  dueAtClose: Day | null;
  timing: Timing;
};

export type PersonReport = {
  record: TrackRecord;
  byWeek: { weekStart: Day; items: DeliveredItem[] }[];
  openTasks: { id: string; title: string; parentTitle: string | null; dueDate: Day | null; projectId: string; projectName: string; overdue: boolean }[];
  pastProjects: { projectId: string; projectName: string; organizationName: string; startDate: Day; endDate: Day | null }[];
};

export async function personReport(userId: string): Promise<PersonReport> {
  const done = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      projectId: tasks.projectId,
      projectName: projects.name,
      deliverableTitle: deliverables.title,
      parentTitle: parent.title,
      closedAt: tasks.closedAt,
      dueAtClose: tasks.dueAtClose,
    })
    .from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .innerJoin(deliverables, eq(deliverables.id, tasks.deliverableId))
    .leftJoin(parent, eq(parent.id, tasks.parentTaskId))
    .where(and(eq(tasks.assigneeId, userId), eq(tasks.status, "done"), isNotNull(tasks.closedAt)))
    .orderBy(desc(tasks.closedAt));
  const items: DeliveredItem[] = done.map((d) => ({ ...d, closedAt: d.closedAt!, timing: closedTiming(d.closedAt!, d.dueAtClose) }));
  const weeks = new Map<Day, DeliveredItem[]>();
  for (const item of items) {
    const ws = weekStart(dayOf(item.closedAt));
    weeks.set(ws, [...(weeks.get(ws) ?? []), item]);
  }
  const day = today();
  const open = await db
    .select({ id: tasks.id, title: tasks.title, parentTitle: parent.title, dueDate: tasks.dueDate, projectId: tasks.projectId, projectName: projects.name })
    .from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .leftJoin(parent, eq(parent.id, tasks.parentTaskId))
    .where(and(eq(tasks.assigneeId, userId), ne(tasks.status, "done")))
    .orderBy(sql`${tasks.dueDate} asc nulls last`);
  const past = await db
    .select({
      projectId: projects.id,
      projectName: projects.name,
      organizationName: organizations.name,
      startDate: assignments.startDate,
      endDate: sql<string | null>`coalesce(${assignments.endDate}, ${projects.endDate})`,
    })
    .from(assignments)
    .innerJoin(projects, eq(projects.id, assignments.projectId))
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(eq(assignments.userId, userId))
    .orderBy(desc(assignments.startDate));
  return {
    record: trackRecord(items),
    byWeek: [...weeks.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([weekStart, list]) => ({ weekStart, items: list })),
    openTasks: open.map((t) => ({ ...t, overdue: t.dueDate !== null && t.dueDate < day })),
    pastProjects: past,
  };
}

export type ProjectReportRow = {
  id: string;
  name: string;
  organizationName: string;
  managerName: string | null;
  deliverables: number;
  done: number;
  doneOnTime: number;
  dueByNow: number;
  overdue: number;
};

export async function projectsReport(): Promise<ProjectReportRow[]> {
  const day = today();
  return db
    .select({
      id: projects.id,
      name: projects.name,
      organizationName: organizations.name,
      managerName: users.name,
      deliverables: sql<number>`count(${deliverables.id})::int`,
      done: sql<number>`count(${deliverables.id}) filter (where ${deliverables.state} = 'done')::int`,
      doneOnTime: sql<number>`count(${deliverables.id}) filter (where ${deliverables.state} = 'done' and (${deliverables.dueAtClose} is null or (${deliverables.doneAt} at time zone 'America/Jamaica')::date <= ${deliverables.dueAtClose}))::int`,
      dueByNow: sql<number>`count(${deliverables.id}) filter (where ${deliverables.dueDate} <= ${day})::int`,
      overdue: sql<number>`count(${deliverables.id}) filter (where ${deliverables.state} = 'open' and ${deliverables.dueDate} < ${day})::int`,
    })
    .from(projects)
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .leftJoin(users, eq(users.id, projects.managerId))
    .leftJoin(deliverables, eq(deliverables.projectId, projects.id))
    .where(ne(projects.status, "closed"))
    .groupBy(projects.id, organizations.name, users.name)
    .orderBy(asc(organizations.name), asc(projects.name));
}

export function sinceFor(range: string | undefined): { since: Day | null; label: string; key: string } {
  const day = today();
  switch (range) {
    case "30":
      return { since: addDays(day, -30), label: "Last 30 days", key: "30" };
    case "365":
      return { since: addDays(day, -365), label: "Last 12 months", key: "365" };
    case "all":
      return { since: null, label: "All time", key: "all" };
    default:
      return { since: addDays(day, -90), label: "Last 90 days", key: "90" };
  }
}
