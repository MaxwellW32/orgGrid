import { describe, expect, it } from "vitest";
import { bookedUntil, capacityCheck, freeFrom, overlaps, type Booking } from "@/lib/capacity";
import { addDays, dayOf, weekStart } from "@/lib/dates";
import { closedTiming, daysLate, isOverdue, statusChange, trackRecord, weekState } from "@/lib/delivery";
import { senderFor } from "@/lib/mail/config";
import { demoLoginEnabled, isTestEmail, personaEmails } from "@/lib/test-mode";
import { canPlanProject, canRequestStaff, canSearchSkills, canViewProject, canWithdrawRequest, canWorkOnTask, navFor, type Viewer } from "@/lib/permissions";

const booking = (projectId: string, start: string, end: string | null): Booking => ({ projectId, projectName: projectId, start, end });

describe("capacity", () => {
  it("overlaps treats a null end as running on", () => {
    expect(overlaps({ start: "2027-01-01", end: "2027-01-10" }, { start: "2027-01-10", end: null })).toBe(true);
    expect(overlaps({ start: "2027-01-01", end: "2027-01-09" }, { start: "2027-01-10", end: null })).toBe(false);
    expect(overlaps({ start: "2027-02-01", end: null }, { start: "2027-01-01", end: "2027-01-31" })).toBe(false);
  });

  it("staff take one project at a time", () => {
    const busy = [booking("a", "2027-01-01", "2027-03-31")];
    expect(capacityCheck("staff", busy, { projectId: "b", start: "2027-03-01", end: null }).ok).toBe(false);
    expect(capacityCheck("staff", busy, { projectId: "b", start: "2027-04-01", end: null }).ok).toBe(true);
    // The same project again (a booking being changed) never conflicts with itself.
    expect(capacityCheck("staff", busy, { projectId: "a", start: "2027-01-01", end: null }).ok).toBe(true);
  });

  it("managers lead two at a time, counted per day", () => {
    const two = [booking("a", "2027-01-01", "2027-02-28"), booking("b", "2027-03-01", "2027-04-30")];
    // a and b never overlap each other, so a third overlapping each one alone is fine.
    expect(capacityCheck("manager", two, { projectId: "c", start: "2027-02-01", end: "2027-03-31" }).ok).toBe(true);
    const overlapping = [booking("a", "2027-01-01", "2027-06-30"), booking("b", "2027-03-01", null)];
    expect(capacityCheck("manager", overlapping, { projectId: "c", start: "2027-01-15", end: "2027-02-15" }).ok).toBe(true);
    const third = capacityCheck("manager", overlapping, { projectId: "c", start: "2027-02-01", end: "2027-03-15" });
    expect(third.ok).toBe(false);
    if (!third.ok) expect(third.conflicts.map((c) => c.projectId).sort()).toEqual(["a", "b"]);
  });

  it("HR and admins are never booked", () => {
    expect(capacityCheck("hr", [], { projectId: "a", start: "2027-01-01", end: null }).ok).toBe(false);
  });

  it("freeFrom and bookedUntil", () => {
    const bookings = [
      { start: "2027-01-01", end: "2027-01-31" },
      { start: "2027-02-01", end: "2027-02-14" },
    ];
    expect(freeFrom(bookings, "2027-01-10")).toBe("2027-02-15");
    expect(freeFrom(bookings, "2027-03-01")).toBe("2027-03-01");
    expect(freeFrom([{ start: "2027-01-01", end: null }], "2027-01-10")).toBeNull();
    expect(bookedUntil(bookings, "2027-01-10")).toBe("2027-01-31");
    expect(bookedUntil([{ start: "2027-01-01", end: null }], "2027-01-10")).toBe("open");
    expect(bookedUntil(bookings, "2027-03-01")).toBeNull();
  });
});

describe("delivery", () => {
  const now = new Date("2027-01-12T15:00:00Z");

  it("closing writes the snapshot and reopening clears it", () => {
    const closed = statusChange({ status: "in_progress", dueDate: "2027-01-10", startedAt: null }, "done", now);
    expect(closed).toMatchObject({ status: "done", closedAt: now, dueAtClose: "2027-01-10" });
    expect(closed.startedAt).toEqual(now);
    const reopened = statusChange({ status: "done", dueDate: "2027-01-10", startedAt: now }, "in_progress", now);
    expect(reopened).toMatchObject({ closedAt: null, dueAtClose: null, startedAt: now });
  });

  it("timing against the due date it closed with", () => {
    expect(closedTiming(now, "2027-01-13")).toBe("early");
    expect(closedTiming(now, dayOf(now))).toBe("on_time");
    expect(closedTiming(now, "2027-01-10")).toBe("late");
    expect(closedTiming(now, null)).toBe("no_due");
    expect(daysLate(now, "2027-01-10")).toBe(2);
    expect(daysLate(now, "2027-01-20")).toBe(0);
  });

  it("overdue only while open", () => {
    expect(isOverdue({ dueDate: "2027-01-01", status: "in_progress" }, "2027-01-02")).toBe(true);
    expect(isOverdue({ dueDate: "2027-01-01", status: "done" }, "2027-01-02")).toBe(false);
    expect(isOverdue({ dueDate: "2027-01-02", status: "todo" }, "2027-01-02")).toBe(false);
  });

  it("track record", () => {
    const record = trackRecord([
      { closedAt: now, dueAtClose: "2027-01-20" },
      { closedAt: now, dueAtClose: "2027-01-10" },
      { closedAt: now, dueAtClose: null },
    ]);
    expect(record).toMatchObject({ delivered: 3, onTime: 1, late: 1, noDue: 1, onTimeRate: 50, averageDaysLate: 2 });
    expect(trackRecord([]).onTimeRate).toBeNull();
  });

  it("week states", () => {
    const today = "2027-01-13";
    const start = weekStart(today);
    const end = addDays(start, 6);
    const base = { booked: true, weekStart: start, weekEnd: end, today };
    expect(weekState({ ...base, booked: false, open: [] })).toBe("free");
    expect(weekState({ ...base, open: [{ dueDate: "2027-01-12", status: "in_progress" }] })).toBe("overdue");
    expect(weekState({ ...base, open: [{ dueDate: "2027-01-15", status: "todo" }] })).toBe("at_risk");
    expect(weekState({ ...base, open: [{ dueDate: "2027-01-15", status: "in_progress" }] })).toBe("on_track");
    const later = addDays(start, 28);
    expect(weekState({ ...base, weekStart: later, weekEnd: addDays(later, 6), open: [{ dueDate: addDays(later, 2), status: "todo" }] })).toBe("on_track");
  });
});

describe("permissions", () => {
  const viewer = (role: Viewer["role"], userId: string = role): Viewer => ({ userId, role, name: role, email: `${role}@x.test` });
  const project = { managerId: "manager", viewerBooked: false };

  it("projects: HR and admins see all; managers their own; staff only where booked", () => {
    expect(canViewProject(viewer("hr"), project)).toBe(true);
    expect(canViewProject(viewer("manager"), project)).toBe(true);
    expect(canViewProject(viewer("manager", "other"), project)).toBe(false);
    expect(canViewProject(viewer("staff"), project)).toBe(false);
    expect(canViewProject(viewer("staff"), { ...project, viewerBooked: true })).toBe(true);
  });

  it("planning, requests and task work", () => {
    expect(canPlanProject(viewer("manager"), project)).toBe(true);
    expect(canPlanProject(viewer("manager", "other"), project)).toBe(false);
    expect(canPlanProject(viewer("staff"), { ...project, viewerBooked: true })).toBe(false);
    expect(canRequestStaff(viewer("manager"), project)).toBe(true);
    expect(canRequestStaff(viewer("hr"), project)).toBe(false);
    expect(canWorkOnTask(viewer("staff"), { ...project, viewerBooked: true }, { assigneeId: "staff" })).toBe(true);
    expect(canWorkOnTask(viewer("staff"), { ...project, viewerBooked: true }, { assigneeId: "someone" })).toBe(false);
  });

  it("requests are withdrawn by their maker while pending", () => {
    expect(canWithdrawRequest(viewer("manager"), { requestedById: "manager", status: "pending" })).toBe(true);
    expect(canWithdrawRequest(viewer("manager"), { requestedById: "manager", status: "approved" })).toBe(false);
    expect(canWithdrawRequest(viewer("manager", "other"), { requestedById: "manager", status: "pending" })).toBe(false);
  });

  it("staff get no search, plan or requests", () => {
    expect(canSearchSkills(viewer("staff"))).toBe(false);
    const hrefs = navFor(viewer("staff")).map((i) => i.href);
    expect(hrefs).not.toContain("/find");
    expect(hrefs).not.toContain("/plan");
    expect(hrefs).not.toContain("/requests");
    expect(navFor(viewer("admin")).map((i) => i.href)).toContain("/admin");
  });
});

describe("the app's name", () => {
  it("is who every email comes from, whatever name EMAIL_FROM carries", () => {
    expect(senderFor("Old name <info@example.com>", undefined)).toBe("PlanHR <info@example.com>");
    expect(senderFor("info@example.com", "other@example.com")).toBe("PlanHR <info@example.com>");
    expect(senderFor(undefined, "account@example.com")).toBe("PlanHR <account@example.com>");
  });
  it("test accounts seeded before the rename still count as test accounts", () => {
    for (const email of personaEmails("admin")) expect(isTestEmail(email)).toBe(true);
    expect(isTestEmail("lorna@planhr.test.example.com")).toBe(false);
  });
});

describe("demo sign-in switch", () => {
  const secret = "x".repeat(16);
  it("is on for a dev server with the test secret, off without it", () => {
    expect(demoLoginEnabled({ NODE_ENV: "development", TEST_MODE_SECRET: secret })).toBe(true);
    expect(demoLoginEnabled({ NODE_ENV: "development", TEST_MODE_SECRET: "short" })).toBe(false);
  });
  it("needs DEMO_LOGIN=on on a built server", () => {
    expect(demoLoginEnabled({ NODE_ENV: "production", TEST_MODE_SECRET: secret })).toBe(false);
    expect(demoLoginEnabled({ NODE_ENV: "production", DEMO_LOGIN: "on", ORGGRID_RELEASE_DIR: "/var/www/orggrid-releases/staging/releases/x" })).toBe(true);
  });
  it("is never on in the production release, whatever .env.local says", () => {
    const env = { NODE_ENV: "production", DEMO_LOGIN: "on", TEST_MODE_SECRET: secret };
    expect(demoLoginEnabled({ ...env, ORGGRID_RELEASE_DIR: "/var/www/orggrid-releases/production/releases/x" })).toBe(false);
    expect(demoLoginEnabled({ ...env, ORGGRID_RELEASE_ROOT: "/var/www/orggrid-releases/production" })).toBe(false);
    expect(demoLoginEnabled({ NODE_ENV: "development", TEST_MODE_SECRET: secret, ORGGRID_RELEASE_ROOT: "/var/www/orggrid-releases/production" })).toBe(false);
  });
});
