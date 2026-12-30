import type { TaskStatus } from "@/lib/constants";
import { addDays, daysBetween, dayOf, weekStart, type Day } from "@/lib/dates";

// Delivery rules, pure so they can be tested: the closure snapshot, on-time, and the state a week shows.

/** What closing or reopening a task writes, besides its status (Trackwise's closure snapshot). */
export function statusChange(
  current: { status: TaskStatus; dueDate: Day | null; startedAt: Date | null },
  next: TaskStatus,
  now: Date,
): { status: TaskStatus; startedAt: Date | null; closedAt: Date | null; dueAtClose: Day | null } {
  const startedAt = current.startedAt ?? (next === "in_progress" || next === "done" ? now : null);
  if (next === "done") return { status: next, startedAt, closedAt: now, dueAtClose: current.dueDate };
  return { status: next, startedAt, closedAt: null, dueAtClose: null };
}

/** Tasks with their subtasks under them. A subtask whose parent isn't in the list (someone else's) stands on its own. */
export function nestSubtasks<T extends { id: string; parentTaskId: string | null }>(rows: T[]): (T & { subtasks: T[] })[] {
  const ids = new Set(rows.map((r) => r.id));
  return rows
    .filter((r) => r.parentTaskId === null || !ids.has(r.parentTaskId))
    .map((r) => ({ ...r, subtasks: rows.filter((s) => s.parentTaskId === r.id) }));
}

export type Timing = "early" | "on_time" | "late" | "no_due";

/** How a closed piece of work did against the due date it had when it closed. */
export function closedTiming(closedAt: Date, dueAtClose: Day | null): Timing {
  if (!dueAtClose) return "no_due";
  const closedOn = dayOf(closedAt);
  if (closedOn < dueAtClose) return "early";
  if (closedOn === dueAtClose) return "on_time";
  return "late";
}

/** Days late (0 when on time or early). */
export function daysLate(closedAt: Date, dueAtClose: Day | null): number {
  if (!dueAtClose) return 0;
  return Math.max(0, daysBetween(dueAtClose, dayOf(closedAt)));
}

export function isOverdue(item: { dueDate: Day | null; status?: TaskStatus; done?: boolean }, today: Day): boolean {
  const closed = item.status === "done" || item.done === true;
  return !closed && item.dueDate !== null && item.dueDate < today;
}

export type TrackRecord = {
  delivered: number;
  onTime: number;
  late: number;
  noDue: number;
  /** Share of dated deliveries on time or early, 0–100, null when nothing dated was delivered. */
  onTimeRate: number | null;
  averageDaysLate: number | null;
};

export function trackRecord(closed: { closedAt: Date; dueAtClose: Day | null }[]): TrackRecord {
  let onTime = 0;
  let late = 0;
  let noDue = 0;
  let lateDays = 0;
  for (const item of closed) {
    const timing = closedTiming(item.closedAt, item.dueAtClose);
    if (timing === "no_due") noDue++;
    else if (timing === "late") {
      late++;
      lateDays += daysLate(item.closedAt, item.dueAtClose);
    } else onTime++;
  }
  const dated = onTime + late;
  return {
    delivered: closed.length,
    onTime,
    late,
    noDue,
    onTimeRate: dated === 0 ? null : Math.round((onTime / dated) * 100),
    averageDaysLate: late === 0 ? (dated === 0 ? null : 0) : Math.round((lateDays / late) * 10) / 10,
  };
}

export type WeekState = "free" | "on_track" | "at_risk" | "overdue";

export const WEEK_STATE_LABEL: Record<WeekState, string> = {
  free: "Free",
  on_track: "On track",
  at_risk: "At risk",
  overdue: "Overdue",
};

/**
 * The state of one person's week on the weekly plan. Free: on no project. Overdue: something due that week (or
 * earlier, for the current week) is still open and its day has passed. At risk: something due that week is still
 * not started while the week is under way or next. Otherwise on track.
 */
export function weekState(input: {
  booked: boolean;
  weekStart: Day;
  weekEnd: Day;
  today: Day;
  /** Open tasks due in this week, plus, for the current week, open tasks due before it. */
  open: { dueDate: Day; status: TaskStatus }[];
}): WeekState {
  if (!input.booked) return "free";
  if (input.open.some((t) => t.dueDate < input.today)) return "overdue";
  const soon = daysBetween(input.today, input.weekStart) <= 7;
  if (soon && input.weekEnd >= input.today && input.open.some((t) => t.status === "todo" || t.status === "blocked")) return "at_risk";
  return "on_track";
}

export type FinishedWeek = { weekStart: Day; onTime: number; late: number; noDue: number };

/** How much was finished in each week, oldest first, ending with this one. A week with nothing finished is there too. */
export function finishedByWeek(closed: { closedAt: Date; dueAtClose: Day | null }[], today: Day, weeks: number): FinishedWeek[] {
  const last = weekStart(today);
  const rows = Array.from({ length: weeks }, (_, i): FinishedWeek => ({ weekStart: addDays(last, (i - weeks + 1) * 7), onTime: 0, late: 0, noDue: 0 }));
  const of = new Map(rows.map((row) => [row.weekStart, row]));
  for (const item of closed) {
    const row = of.get(weekStart(dayOf(item.closedAt)));
    if (!row) continue;
    const timing = closedTiming(item.closedAt, item.dueAtClose);
    row[timing === "late" ? "late" : timing === "no_due" ? "noDue" : "onTime"]++;
  }
  return rows;
}
