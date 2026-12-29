// Calendar days as "YYYY-MM-DD" strings. Bookings and due dates have no time of day, so they are compared as
// text (which sorts the same as the dates) and never pass through a time zone.

export type Day = string;

const DAY_MS = 24 * 60 * 60 * 1000;

export const BUSINESS_TIME_ZONE = "America/Jamaica";

/** Today in the business's time zone (Bluepeak is in Jamaica). */
export function today(now: Date = new Date()): Day {
  return new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The calendar day a moment falls on, in the business's time zone. */
export function dayOf(moment: Date): Day {
  return today(moment);
}

function toUtc(d: Day): number {
  const [y, m, dd] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, dd);
}

function fromUtc(ms: number): Day {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(d: Day, n: number): Day {
  return fromUtc(toUtc(d) + n * DAY_MS);
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: Day, b: Day): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

/** The Monday of the week a day is in. */
export function weekStart(d: Day): Day {
  const weekday = new Date(toUtc(d)).getUTCDay(); // 0 Sunday … 6 Saturday
  return addDays(d, -((weekday + 6) % 7));
}

export function isDay(value: unknown): value is Day {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toUtc(value)) && fromUtc(toUtc(value)) === value;
}

/** "Mon 5 Jan" style, for tables. */
export function formatDay(d: Day | null | undefined, withYear = false): string {
  if (!d) return "—";
  return new Date(toUtc(d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

export function formatWeek(start: Day): string {
  return new Date(toUtc(start)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** "28 Dec – 3 Jan": the days of the week that starts on `start`. */
export function formatWeekRange(start: Day): string {
  return `${formatWeek(start)} – ${formatWeek(addDays(start, 6))}`;
}

export function formatMoment(moment: Date | string | null | undefined): string {
  if (!moment) return "—";
  return new Date(moment).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: BUSINESS_TIME_ZONE,
  });
}
