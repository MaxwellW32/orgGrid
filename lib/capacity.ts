import { PROJECT_LIMIT, type Role } from "@/lib/constants";
import { addDays, type Day } from "@/lib/dates";

// Booking rules, pure so they can be tested. Capacity is counted in projects, never hours: staff are on at most
// one project at a time and managers on at most two (client intake call, 2026-12-21). Both are hard limits.

export type Range = { start: Day; end: Day | null };

/** Whether two day ranges share at least one day. A null end runs on for ever. */
export function overlaps(a: Range, b: Range): boolean {
  const aEndsBeforeB = a.end !== null && a.end < b.start;
  const bEndsBeforeA = b.end !== null && b.end < a.start;
  return !aEndsBeforeB && !bEndsBeforeA;
}

export type Booking = Range & { projectId: string; projectName: string; organizationName?: string };

/**
 * Whether `role` can take on `wanted` given the bookings they already have. Returns the bookings in the way when
 * not. For a manager the limit is how many of their projects overlap on any one day, so two overlapping
 * bookings are fine and a third is not.
 */
export function capacityCheck(role: Role, existing: Booking[], wanted: Range & { projectId: string }): { ok: true } | { ok: false; limit: number; conflicts: Booking[] } {
  const limit = PROJECT_LIMIT[role];
  const others = existing.filter((b) => b.projectId !== wanted.projectId && overlaps(b, wanted));
  if (limit === 0) return { ok: false, limit, conflicts: others };
  if (others.length < limit) return { ok: true };
  if (limit === 1) return { ok: false, limit, conflicts: others };
  // For limit 2+: the wanted range is fine unless some day inside it is already covered `limit` times.
  const days = new Set<Day>([wanted.start, ...others.map((b) => (b.start > wanted.start ? b.start : wanted.start))]);
  for (const d of days) {
    const covering = others.filter((b) => b.start <= d && (b.end === null || b.end >= d));
    if (covering.length >= limit && (wanted.end === null || d <= wanted.end)) return { ok: false, limit, conflicts: covering };
  }
  return { ok: true };
}

/** The first day from `from` on which the person has no booking at all (null if they are booked for ever). */
export function freeFrom(bookings: Range[], from: Day): Day | null {
  let day = from;
  for (let guard = 0; guard < 1000; guard++) {
    const blocking = bookings.filter((b) => b.start <= day && (b.end === null || b.end >= day));
    if (blocking.length === 0) return day;
    if (blocking.some((b) => b.end === null)) return null;
    day = addDays(blocking.map((b) => b.end!).sort().at(-1)!, 1);
  }
  return null;
}

/** "Booked until 12 Mar" wording's source: the last day of the booking that covers `on`, or null if free that day. */
export function bookedUntil(bookings: Range[], on: Day): Day | "open" | null {
  const covering = bookings.filter((b) => b.start <= on && (b.end === null || b.end >= on));
  if (covering.length === 0) return null;
  if (covering.some((b) => b.end === null)) return "open";
  return covering.map((b) => b.end!).sort().at(-1)!;
}

export function capacityMessage(name: string, role: Role, conflicts: Booking[]): string {
  const limit = PROJECT_LIMIT[role];
  const on = conflicts.map((c) => c.projectName).join(" and ");
  if (limit === 0) return `${name} is not booked onto projects (their role is ${role}).`;
  if (limit === 1) return `${name} is already booked on ${on} for those dates. Staff are on one project at a time.`;
  return `${name} already manages ${on} on those dates. Managers lead at most ${limit} projects at a time.`;
}
