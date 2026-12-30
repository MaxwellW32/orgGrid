import "server-only";
import { and, asc, eq, inArray, min, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { sessions, skills, staffingRequests, userSkills, users } from "@/db/schema";
import { GuardError } from "@/lib/action-result";
import { bookedUntil, capacityCheck, freeFrom, overlaps, type Booking } from "@/lib/capacity";
import { SKILL_LEVELS, type Role, type SkillLevel } from "@/lib/constants";
import { today, type Day } from "@/lib/dates";
import { bookingsFor } from "@/lib/dal/bookings";

export type PersonSkill = { skillId: string; name: string; level: SkillLevel };

export type PersonRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string | null;
  department: string | null;
  location: string | null;
  phone: string | null;
  active: boolean;
  reportsToId: string | null;
  reportsToName: string | null;
  skills: PersonSkill[];
  bookings: Booking[];
  /** The project(s) they are on today. */
  currentProjects: Booking[];
  /** First day from today with no booking; null when booked with no end. */
  freeFrom: Day | null;
};

const boss = alias(users, "boss");

export async function skillsOf(userIds: string[]): Promise<Map<string, PersonSkill[]>> {
  const map = new Map<string, PersonSkill[]>();
  if (userIds.length === 0) return map;
  const rows = await db
    .select({ userId: userSkills.userId, skillId: skills.id, name: skills.name, level: userSkills.level })
    .from(userSkills)
    .innerJoin(skills, eq(skills.id, userSkills.skillId))
    .where(inArray(userSkills.userId, userIds))
    .orderBy(asc(skills.name));
  for (const row of rows) {
    const list = map.get(row.userId) ?? [];
    list.push({ skillId: row.skillId, name: row.name, level: row.level });
    map.set(row.userId, list);
  }
  return map;
}

export type PeopleFilters = { q?: string; skillIds?: string[]; role?: Role; availability?: "free" | "booked"; includeInactive?: boolean };

/** What someone typed, as words that each have to match something. */
export const searchWords = (q: string) => q.split(/[\s,]+/).filter(Boolean).slice(0, 8);

export async function listPeople(filters: PeopleFilters = {}): Promise<PersonRow[]> {
  const parts: SQL[] = [];
  if (!filters.includeInactive) parts.push(eq(users.active, true));
  if (filters.role) parts.push(eq(users.role, filters.role));
  // Every word has to match, each anywhere: "python kingston" is someone in Kingston who knows Python.
  for (const word of searchWords(filters.q ?? "")) {
    const like = `%${word.replace(/[\\%_]/g, "\\$&")}%`;
    parts.push(sql`(${users.name} ilike ${like} or ${users.email} ilike ${like} or coalesce(${users.title}, '') ilike ${like} or coalesce(${users.location}, '') ilike ${like}
      or exists (select 1 from ${userSkills} inner join ${skills} on ${skills.id} = ${userSkills.skillId} where ${userSkills.userId} = ${users.id} and ${skills.name} ilike ${like}))`);
  }
  for (const skillId of filters.skillIds ?? []) {
    parts.push(sql`exists (select 1 from ${userSkills} where ${userSkills.userId} = ${users.id} and ${userSkills.skillId} = ${skillId})`);
  }
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      title: users.title,
      department: users.department,
      location: users.location,
      phone: users.phone,
      active: users.active,
      reportsToId: users.reportsToId,
      reportsToName: boss.name,
    })
    .from(users)
    .leftJoin(boss, eq(boss.id, users.reportsToId))
    .where(parts.length ? and(...parts) : undefined)
    .orderBy(asc(users.name));
  const ids = rows.map((r) => r.id);
  const [skillMap, bookingMap] = await Promise.all([skillsOf(ids), bookingsFor(db, ids)]);
  const day = today();
  const people = rows.map((row): PersonRow => {
    const bookings = bookingMap.get(row.id) ?? [];
    return {
      ...row,
      skills: skillMap.get(row.id) ?? [],
      bookings,
      currentProjects: bookings.filter((b) => b.start <= day && (b.end === null || b.end >= day)),
      freeFrom: freeFrom(bookings, day),
    };
  });
  if (filters.availability === "free") return people.filter((p) => p.currentProjects.length === 0);
  if (filters.availability === "booked") return people.filter((p) => p.currentProjects.length > 0);
  return people;
}

export type Access = { email: string; state: "joined" | "invited" | "added"; at: Date | null };

/** Whether each person has signed in yet, was sent an invite, or was only added: for the Admin page. */
export async function accessOf(): Promise<Map<string, Access>> {
  const [rows, signedIn] = await Promise.all([
    db.select({ id: users.id, email: sql<string>`lower(${users.email})`, invitedAt: users.invitedAt, joinedAt: users.joinedAt }).from(users),
    // Whoever signed in before `joined_at` existed, and the test accounts, which sign in their own way.
    db.select({ id: sessions.userId, at: min(sessions.createdAt) }).from(sessions).groupBy(sessions.userId),
  ]);
  const first = new Map(signedIn.map((s) => [s.id, s.at]));
  return new Map(
    rows.map((r): [string, Access] => {
      const joined = r.joinedAt ?? first.get(r.id) ?? null;
      return [r.id, { email: r.email, ...(joined ? { state: "joined", at: joined } : r.invitedAt ? { state: "invited", at: r.invitedAt } : { state: "added", at: null }) }];
    }),
  );
}

export async function getPerson(id: string): Promise<PersonRow> {
  const [person] = (await listPeople({ includeInactive: true })).filter((p) => p.id === id);
  if (!person) throw new GuardError("not_found");
  return person;
}

export type Candidate = PersonRow & {
  available: boolean;
  bookedUntil: Day | "open" | null;
  pendingRequests: number;
};

/**
 * Find people (the manager's search): active staff with every chosen skill who match what was typed, and whether they are
 * free from `from` (to `until`, or open-ended). Booked people are returned too, marked, so the manager sees why. Free
 * people first, then whoever is best at the chosen skills.
 */
export async function findCandidates(input: { q?: string; skillIds: string[]; from: Day; until: Day | null }): Promise<Candidate[]> {
  const people = await listPeople({ q: input.q, skillIds: input.skillIds, role: "staff" });
  const ids = people.map((p) => p.id);
  const pending = ids.length
    ? await db
        .select({ userId: staffingRequests.userId, start: staffingRequests.startDate, end: staffingRequests.endDate })
        .from(staffingRequests)
        .where(and(inArray(staffingRequests.userId, ids), eq(staffingRequests.status, "pending")))
    : [];
  const wanted = { start: input.from, end: input.until };
  const strength = (p: PersonRow) => p.skills.filter((s) => input.skillIds.includes(s.skillId)).reduce((sum, s) => sum + SKILL_LEVELS.indexOf(s.level), 0);
  return people
    .map((p) => ({
      ...p,
      available: capacityCheck(p.role, p.bookings, { ...wanted, projectId: "" }).ok,
      bookedUntil: bookedUntil(p.bookings, input.from),
      pendingRequests: pending.filter((r) => r.userId === p.id && overlaps({ start: r.start, end: r.end }, wanted)).length,
    }))
    .sort((a, b) => Number(b.available) - Number(a.available) || strength(b) - strength(a) || b.skills.length - a.skills.length || a.name.localeCompare(b.name));
}

export async function allSkills() {
  return db
    .select({
      id: skills.id,
      name: skills.name,
      category: skills.category,
      people: sql<number>`(select count(*)::int from ${userSkills} where ${userSkills.skillId} = ${skills.id})`,
    })
    .from(skills)
    .orderBy(asc(skills.name));
}

/** Everyone active, for pickers (owner, assignee, reports to). */
export async function peopleOptions(filter?: { roles?: Role[] }) {
  return db
    .select({ id: users.id, name: users.name, role: users.role })
    .from(users)
    .where(and(eq(users.active, true), filter?.roles ? inArray(users.role, filter.roles) : undefined))
    .orderBy(asc(users.name));
}
