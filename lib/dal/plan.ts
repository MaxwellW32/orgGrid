import "server-only";
import { and, eq, gte, inArray, isNotNull, lte, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { projects, tasks } from "@/db/schema";
import { overlaps, type Booking } from "@/lib/capacity";
import type { TaskStatus } from "@/lib/constants";
import { addDays, dayOf, isDay, today, weekStart, type Day } from "@/lib/dates";
import { weekState, type WeekState } from "@/lib/delivery";
import { listPeople, type PersonRow } from "@/lib/dal/people";
import { scopeWhere } from "@/lib/dal/scope-where";
import type { Scope } from "@/lib/scope";

// The weekly plan: people down the side, weeks across (the spreadsheet the client keeps today).

/** A task in someone's week: due then, still open from before (this week only), or finished then. */
export type PlanTask = { id: string; title: string; parentTitle: string | null; projectId: string; dueDate: Day | null; status: TaskStatus; state: "overdue" | "due" | "done"; late: boolean };

export type PlanCell = {
  weekStart: Day;
  projects: { id: string; name: string; organizationName: string }[];
  /** Overdue first, then by due date, then what was finished. */
  tasks: PlanTask[];
  state: WeekState;
};

export type PlanRow = { person: Pick<PersonRow, "id" | "name" | "title" | "role">; cells: PlanCell[] };

/** `start` is the Monday of the first week shown (this week when left out). */
export type PlanFilters = { /** Only people on, or leading, one of these projects that week. */ scope?: Scope; managerId?: string; skillId?: string; start?: Day; weeks?: number };

const parent = alias(tasks, "parent");

const TASK_ORDER = { overdue: 0, due: 1, done: 2 };

export async function weeklyPlan(filters: PlanFilters = {}): Promise<{ weeks: Day[]; rows: PlanRow[]; thisWeek: Day }> {
  const now = today();
  const thisWeek = weekStart(now);
  const first = filters.start ?? thisWeek;
  const weeks = Array.from({ length: filters.weeks ?? 1 }, (_, i) => addDays(first, i * 7));
  const last = addDays(weeks.at(-1)!, 6);

  let people = (await listPeople({ skillIds: filters.skillId ? [filters.skillId] : undefined })).filter(
    (p) => p.role === "staff" || p.role === "manager",
  );
  const window = { start: first, end: last };
  const only = scopeWhere(filters.scope);
  if (only) {
    const theirs = new Set((await db.select({ id: projects.id }).from(projects).where(only)).map((r) => r.id));
    people = people.filter((p) => p.bookings.some((b) => theirs.has(b.projectId) && overlaps(b, window)));
  }
  if (filters.managerId) {
    const managed = new Set((await db.select({ id: projects.id }).from(projects).where(eq(projects.managerId, filters.managerId))).map((r) => r.id));
    people = people.filter((p) => p.id === filters.managerId || p.bookings.some((b) => managed.has(b.projectId) && overlaps(b, window)));
  }

  const ids = people.map((p) => p.id);
  const taskRows = ids.length
    ? await db
        .select({
          id: tasks.id,
          title: tasks.title,
          parentTitle: parent.title,
          projectId: tasks.projectId,
          assigneeId: tasks.assigneeId,
          dueDate: tasks.dueDate,
          status: tasks.status,
          closedAt: tasks.closedAt,
          dueAtClose: tasks.dueAtClose,
        })
        .from(tasks)
        .leftJoin(parent, eq(parent.id, tasks.parentTaskId))
        .where(
          and(
            inArray(tasks.assigneeId, ids),
            or(
              and(ne(tasks.status, "done"), isNotNull(tasks.dueDate), lte(tasks.dueDate, last)),
              and(eq(tasks.status, "done"), gte(tasks.closedAt, sql`${first}::date - interval '1 day'`)),
            ),
          ),
        )
    : [];

  const rows = people.map((person): PlanRow => {
    const mine = taskRows.filter((t) => t.assigneeId === person.id);
    const cells = weeks.map((ws): PlanCell => {
      const we = addDays(ws, 6);
      const booked: Booking[] = person.bookings.filter((b) => overlaps(b, { start: ws, end: we }));
      const isCurrent = ws === thisWeek;
      const open = mine.flatMap((t) => (t.status !== "done" && t.dueDate !== null && (t.dueDate >= ws || isCurrent) && t.dueDate <= we ? [{ ...t, dueDate: t.dueDate }] : []));
      const closed = mine.filter((t) => t.status === "done" && t.closedAt !== null && dayOf(t.closedAt) >= ws && dayOf(t.closedAt) <= we);
      const shown: PlanTask[] = [
        ...open.map((t) => ({ id: t.id, title: t.title, parentTitle: t.parentTitle, projectId: t.projectId, dueDate: t.dueDate, status: t.status, state: t.dueDate < now ? ("overdue" as const) : ("due" as const), late: false })),
        ...closed.map((t) => ({
          id: t.id,
          title: t.title,
          parentTitle: t.parentTitle,
          projectId: t.projectId,
          dueDate: t.dueAtClose,
          status: t.status,
          state: "done" as const,
          late: t.dueAtClose !== null && dayOf(t.closedAt!) > t.dueAtClose,
        })),
      ];
      return {
        weekStart: ws,
        projects: [...new Map(booked.map((b) => [b.projectId, { id: b.projectId, name: b.projectName, organizationName: b.organizationName ?? "" }])).values()],
        tasks: shown.sort((a, b) => TASK_ORDER[a.state] - TASK_ORDER[b.state] || (a.dueDate ?? "").localeCompare(b.dueDate ?? "")),
        state: weekState({ booked: booked.length > 0, weekStart: ws, weekEnd: we, today: now, open }),
      };
    });
    return { person: { id: person.id, name: person.name, title: person.title, role: person.role }, cells };
  });
  return { weeks, rows, thisWeek };
}

/** The Monday a page's `?week=` names, or this week's. */
export function weekFrom(param: string | undefined): Day {
  return weekStart(isDay(param) ? param : today());
}
