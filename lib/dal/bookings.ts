import "server-only";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db, type DbOrTx, type Tx } from "@/db";
import { assignments, organizations, projects, users } from "@/db/schema";
import { GuardError } from "@/lib/action-result";
import { capacityCheck, capacityMessage, type Booking, type Range } from "@/lib/capacity";
import type { Role } from "@/lib/constants";

// What each person is booked on: their assignments, and the projects they manage, on projects that are not
// closed. lib/capacity.ts decides whether one more fits.

export async function bookingsFor(tx: DbOrTx, userIds: string[]): Promise<Map<string, Booking[]>> {
  const map = new Map<string, Booking[]>();
  if (userIds.length === 0) return map;
  const booked = await tx
    .select({
      userId: assignments.userId,
      projectId: projects.id,
      projectName: projects.name,
      organizationName: organizations.name,
      start: assignments.startDate,
      end: sql<string | null>`coalesce(${assignments.endDate}, ${projects.endDate})`,
    })
    .from(assignments)
    .innerJoin(projects, eq(projects.id, assignments.projectId))
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(and(inArray(assignments.userId, userIds), ne(projects.status, "closed")));
  const managed = await tx
    .select({ userId: projects.managerId, projectId: projects.id, projectName: projects.name, organizationName: organizations.name, start: projects.startDate, end: projects.endDate })
    .from(projects)
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .where(and(inArray(projects.managerId, userIds), ne(projects.status, "closed")));
  for (const row of [...booked, ...managed]) {
    if (!row.userId) continue;
    const list = map.get(row.userId) ?? [];
    list.push({ projectId: row.projectId, projectName: row.projectName, organizationName: row.organizationName, start: row.start, end: row.end });
    map.set(row.userId, list);
  }
  return map;
}

/**
 * Inside a transaction: takes the person's booking lock (so two approvals cannot both book them), then refuses
 * with the reason unless one more booking on `wanted` fits their role's limit.
 */
export async function assertCapacity(tx: Tx, userId: string, wanted: Range & { projectId: string }): Promise<{ name: string; role: Role }> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`booking:${userId}`}))`);
  const [person] = await tx.select({ name: users.name, role: users.role, active: users.active }).from(users).where(eq(users.id, userId));
  if (!person) throw new GuardError("not_found");
  if (!person.active) throw new GuardError("conflict", `${person.name} no longer works here, so they can't be booked.`);
  const bookings = (await bookingsFor(tx, [userId])).get(userId) ?? [];
  const check = capacityCheck(person.role, bookings, wanted);
  if (!check.ok) throw new GuardError("conflict", capacityMessage(person.name, person.role, check.conflicts));
  return { name: person.name, role: person.role };
}

export async function bookingsOfOne(userId: string) {
  return (await bookingsFor(db, [userId])).get(userId) ?? [];
}
