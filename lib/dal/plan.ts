import "server-only";
import { and, eq, gte, inArray, isNotNull, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { projects, tasks } from "@/db/schema";
import { overlaps, type Booking } from "@/lib/capacity";
import type { TaskStatus } from "@/lib/constants";
import { addDays, dayOf, today, weekStart, type Day } from "@/lib/dates";
import { weekState, type WeekState } from "@/lib/delivery";
import { listPeople, type PersonRow } from "@/lib/dal/people";

// The weekly plan: people down the side, weeks across (the spreadsheet the client keeps today).

export type PlanCell = {
  weekStart: Day;
  projects: { id: string; name: string }[];
  due: number;
  done: number;
  late: number;
  state: WeekState;
};

export type PlanRow = { person: Pick<PersonRow, "id" | "name" | "title" | "role">; cells: PlanCell[] };

export type PlanFilters = { projectId?: string; managerId?: string; skillId?: string; weeksBack?: number; weeks?: number };

export async function weeklyPlan(filters: PlanFilters = {}): Promise<{ weeks: Day[]; rows: PlanRow[]; thisWeek: Day }> {
  const now = today();
  const thisWeek = weekStart(now);
  const first = addDays(thisWeek, -7 * (filters.weeksBack ?? 2));
  const count = filters.weeks ?? 12;
  const weeks = Array.from({ length: count }, (_, i) => addDays(first, i * 7));
  const last = addDays(weeks.at(-1)!, 6);

  let people = (await listPeople({ skillIds: filters.skillId ? [filters.skillId] : undefined })).filter(
    (p) => p.role === "staff" || p.role === "manager",
  );
  const window = { start: first, end: last };
  if (filters.projectId) people = people.filter((p) => p.bookings.some((b) => b.projectId === filters.projectId && overlaps(b, window)));
  if (filters.managerId) {
    const managed = new Set((await db.select({ id: projects.id }).from(projects).where(eq(projects.managerId, filters.managerId))).map((r) => r.id));
    people = people.filter((p) => p.id === filters.managerId || p.bookings.some((b) => managed.has(b.projectId) && overlaps(b, window)));
  }

  const ids = people.map((p) => p.id);
  const taskRows = ids.length
    ? await db
        .select({ assigneeId: tasks.assigneeId, dueDate: tasks.dueDate, status: tasks.status, closedAt: tasks.closedAt, dueAtClose: tasks.dueAtClose })
        .from(tasks)
        .innerJoin(projects, eq(projects.id, tasks.projectId))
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
      const open = mine
        .filter((t) => t.status !== "done" && t.dueDate !== null && (t.dueDate >= ws || isCurrent) && t.dueDate <= we)
        .map((t) => ({ dueDate: t.dueDate!, status: t.status as TaskStatus }));
      const closed = mine.filter((t) => t.status === "done" && t.closedAt !== null && dayOf(t.closedAt) >= ws && dayOf(t.closedAt) <= we);
      const projectsThisWeek = [...new Map(booked.map((b) => [b.projectId, { id: b.projectId, name: b.projectName }])).values()];
      return {
        weekStart: ws,
        projects: projectsThisWeek,
        due: mine.filter((t) => t.dueDate !== null && t.dueDate >= ws && t.dueDate <= we).length,
        done: closed.length,
        late: closed.filter((t) => t.dueAtClose !== null && dayOf(t.closedAt!) > t.dueAtClose).length,
        state: weekState({ booked: booked.length > 0, weekStart: ws, weekEnd: we, today: now, open }),
      };
    });
    return { person: { id: person.id, name: person.name, title: person.title, role: person.role }, cells };
  });
  return { weeks, rows, thisWeek };
}
