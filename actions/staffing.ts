"use server";

import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { assignments, projects, staffingRequests, users } from "@/db/schema";
import { GuardError, ok, type ActionResult } from "@/lib/action-result";
import { capacityCheck, capacityMessage } from "@/lib/capacity";
import { LIMITS } from "@/lib/constants";
import { formatDay } from "@/lib/dates";
import { record } from "@/lib/dal/audit";
import { assertCapacity, bookingsFor } from "@/lib/dal/bookings";
import { loadProject } from "@/lib/dal/projects";
import { formAction, id, optionalDay, optionalText, requiredDay } from "@/lib/forms";
import { canRequestStaff, canStaff } from "@/lib/permissions";
import { requireAllowed, requireViewer } from "@/lib/viewer";

// Staffing: a manager asks for a person, HR approves (which books them) or declines. Booked people cannot be
// asked for at all, and approval checks again, because someone else may have booked them in between.

const range = (d: { startDate: string; endDate: string | null }) => {
  if (d.endDate && d.endDate < d.startDate) throw new GuardError("conflict", "The end date is before the start date.");
  return { start: d.startDate, end: d.endDate };
};

async function personName(tx: Tx, userId: string) {
  const [p] = await tx.select({ name: users.name }).from(users).where(eq(users.id, userId));
  if (!p) throw new GuardError("not_found");
  return p.name;
}

export async function requestStaff(form: FormData): Promise<ActionResult> {
  const schema = z.object({ projectId: id, userId: id, startDate: requiredDay, endDate: optionalDay, note: optionalText(LIMITS.text) });
  return formAction("requestStaff", schema, form, async (data) => {
    const viewer = await requireViewer();
    const { project, access } = await loadProject(viewer, data.projectId);
    if (!canRequestStaff(viewer, access)) throw new GuardError("forbidden");
    const wanted = range(data);
    await db.transaction(async (tx) => {
      const [person] = await tx.select({ name: users.name, role: users.role, active: users.active }).from(users).where(eq(users.id, data.userId));
      if (!person?.active) throw new GuardError("not_found");
      const bookings = (await bookingsFor(tx, [data.userId])).get(data.userId) ?? [];
      const check = capacityCheck(person.role, bookings, { ...wanted, projectId: project.id });
      if (!check.ok) throw new GuardError("conflict", capacityMessage(person.name, person.role, check.conflicts));
      const [dupe] = await tx
        .select({ id: staffingRequests.id })
        .from(staffingRequests)
        .where(and(eq(staffingRequests.projectId, project.id), eq(staffingRequests.userId, data.userId), eq(staffingRequests.status, "pending")));
      if (dupe) throw new GuardError("conflict", `You already asked for ${person.name} on ${project.name}; it is waiting for HR.`);
      const [request] = await tx.insert(staffingRequests).values({ ...data, requestedById: viewer.userId }).returning({ id: staffingRequests.id });
      await record(tx, {
        actorId: viewer.userId,
        entityType: "request",
        entityId: request.id,
        projectId: project.id,
        action: "requested",
        summary: `Asked for ${person.name} on ${project.name} from ${formatDay(data.startDate)}${data.endDate ? ` to ${formatDay(data.endDate)}` : ""}`,
        after: data,
      });
    });
    return ok(undefined, "Request sent to HR.");
  });
}

export async function withdrawRequest(form: FormData): Promise<ActionResult> {
  return formAction("withdrawRequest", z.object({ id }), form, async ({ id: requestId }) => {
    const viewer = await requireViewer();
    await db.transaction(async (tx) => {
      const [request] = await tx.select().from(staffingRequests).where(eq(staffingRequests.id, requestId)).for("update");
      if (!request) throw new GuardError("not_found");
      if (request.status !== "pending") throw new GuardError("conflict", "That request was already decided.");
      if (request.requestedById !== viewer.userId && viewer.role !== "hr" && viewer.role !== "admin") throw new GuardError("forbidden");
      await tx.update(staffingRequests).set({ status: "withdrawn", decidedById: viewer.userId, decidedAt: new Date() }).where(eq(staffingRequests.id, requestId));
      await record(tx, { actorId: viewer.userId, entityType: "request", entityId: requestId, projectId: request.projectId, action: "withdrawn", summary: `Withdrew the request for ${await personName(tx, request.userId)}` });
    });
    return ok(undefined, "Request withdrawn.");
  });
}

/** Books a person on a project (approval and HR's direct booking both come here). */
async function book(tx: Tx, input: { projectId: string; userId: string; startDate: string; endDate: string | null; requestId: string | null; actorId: string }) {
  const [project] = await tx.select({ name: projects.name, status: projects.status }).from(projects).where(eq(projects.id, input.projectId));
  if (!project) throw new GuardError("not_found");
  if (project.status === "closed") throw new GuardError("conflict", `${project.name} is completed, so nobody can be booked on it.`);
  const person = await assertCapacity(tx, input.userId, { projectId: input.projectId, start: input.startDate, end: input.endDate });
  const [assignment] = await tx
    .insert(assignments)
    .values({ projectId: input.projectId, userId: input.userId, startDate: input.startDate, endDate: input.endDate, requestId: input.requestId, createdById: input.actorId })
    .returning({ id: assignments.id });
  await record(tx, {
    actorId: input.actorId,
    entityType: "assignment",
    entityId: assignment.id,
    projectId: input.projectId,
    action: "booked",
    summary: `Booked ${person.name} on ${project.name} from ${formatDay(input.startDate)}${input.endDate ? ` to ${formatDay(input.endDate)}` : ""}`,
    after: { userId: input.userId, startDate: input.startDate, endDate: input.endDate },
  });
  return person;
}

export async function approveRequest(form: FormData): Promise<ActionResult> {
  return formAction("approveRequest", z.object({ id, note: optionalText(LIMITS.text) }), form, async ({ id: requestId, note }) => {
    const viewer = await requireAllowed(canStaff);
    const declined = await db.transaction(async (tx) => {
      const [request] = await tx.select().from(staffingRequests).where(eq(staffingRequests.id, requestId)).for("update");
      if (!request) throw new GuardError("not_found");
      if (request.status !== "pending") throw new GuardError("conflict", "That request was already decided.");
      const person = await book(tx, { ...request, requestId, actorId: viewer.userId });
      await tx.update(staffingRequests).set({ status: "approved", decidedById: viewer.userId, decidedAt: new Date(), decisionNote: note }).where(eq(staffingRequests.id, requestId));
      await record(tx, { actorId: viewer.userId, entityType: "request", entityId: requestId, projectId: request.projectId, action: "approved", summary: `Approved the request for ${person.name}`, reason: note });

      // Other requests for the same person that no longer fit are declined now, with the reason.
      const others = await tx
        .select()
        .from(staffingRequests)
        .where(and(eq(staffingRequests.userId, request.userId), eq(staffingRequests.status, "pending"), ne(staffingRequests.id, requestId)));
      const [booked] = await tx.select({ name: projects.name }).from(projects).where(eq(projects.id, request.projectId));
      let count = 0;
      for (const other of others) {
        const bookings = (await bookingsFor(tx, [other.userId])).get(other.userId) ?? [];
        if (capacityCheck(person.role, bookings, { projectId: other.projectId, start: other.startDate, end: other.endDate }).ok) continue;
        const reason = `${person.name} was booked on ${booked?.name ?? "another project"} for those dates.`;
        await tx.update(staffingRequests).set({ status: "declined", decidedById: viewer.userId, decidedAt: new Date(), decisionNote: reason }).where(eq(staffingRequests.id, other.id));
        await record(tx, { actorId: viewer.userId, entityType: "request", entityId: other.id, projectId: other.projectId, action: "declined", summary: `Declined the request for ${person.name} automatically`, reason });
        count++;
      }
      return count;
    });
    return ok(undefined, declined ? `Approved. ${declined} other request(s) for the same person were declined.` : "Approved and booked.");
  });
}

export async function declineRequest(form: FormData): Promise<ActionResult> {
  return formAction("declineRequest", z.object({ id, note: optionalText(LIMITS.text) }), form, async ({ id: requestId, note }) => {
    const viewer = await requireAllowed(canStaff);
    await db.transaction(async (tx) => {
      const [request] = await tx.select().from(staffingRequests).where(eq(staffingRequests.id, requestId)).for("update");
      if (!request) throw new GuardError("not_found");
      if (request.status !== "pending") throw new GuardError("conflict", "That request was already decided.");
      await tx.update(staffingRequests).set({ status: "declined", decidedById: viewer.userId, decidedAt: new Date(), decisionNote: note }).where(eq(staffingRequests.id, requestId));
      await record(tx, { actorId: viewer.userId, entityType: "request", entityId: requestId, projectId: request.projectId, action: "declined", summary: `Declined the request for ${await personName(tx, request.userId)}`, reason: note });
    });
    return ok(undefined, "Declined.");
  });
}

/** HR books someone directly, without a request. */
export async function bookDirectly(form: FormData): Promise<ActionResult> {
  const schema = z.object({ projectId: id, userId: id, startDate: requiredDay, endDate: optionalDay });
  return formAction("bookDirectly", schema, form, async (data) => {
    const viewer = await requireAllowed(canStaff);
    range(data);
    await db.transaction((tx) => book(tx, { ...data, requestId: null, actorId: viewer.userId }));
    return ok(undefined, "Booked.");
  });
}

/** HR changes a booking's dates, or ends it (an end date, never a deletion, so history stays true). */
export async function changeAssignment(form: FormData): Promise<ActionResult> {
  const schema = z.object({ id, startDate: requiredDay, endDate: optionalDay });
  return formAction("changeAssignment", schema, form, async ({ id: assignmentId, ...dates }) => {
    const viewer = await requireAllowed(canStaff);
    const wanted = range(dates);
    await db.transaction(async (tx) => {
      const [before] = await tx.select().from(assignments).where(eq(assignments.id, assignmentId)).for("update");
      if (!before) throw new GuardError("not_found");
      await tx.update(assignments).set(dates).where(eq(assignments.id, assignmentId));
      const person = await assertCapacity(tx, before.userId, { projectId: before.projectId, ...wanted });
      await record(tx, {
        actorId: viewer.userId,
        entityType: "assignment",
        entityId: assignmentId,
        projectId: before.projectId,
        action: "changed",
        summary: `Changed ${person.name}'s booking to ${formatDay(dates.startDate)} – ${dates.endDate ? formatDay(dates.endDate) : "open"}`,
        before: { startDate: before.startDate, endDate: before.endDate },
        after: dates,
      });
    });
    return ok(undefined, "Booking updated.");
  });
}
