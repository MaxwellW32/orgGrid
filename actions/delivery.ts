"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { comments, deliverables, taskSteps, tasks } from "@/db/schema";
import { GuardError, ok, type ActionResult } from "@/lib/action-result";
import { LIMITS, TASK_STATUS_LABEL, TASK_STATUSES } from "@/lib/constants";
import { formatDay } from "@/lib/dates";
import { statusChange } from "@/lib/delivery";
import { diff, record } from "@/lib/dal/audit";
import { loadProject } from "@/lib/dal/projects";
import { checkbox, formAction, id, optionalDay, optionalId, optionalText, requiredText } from "@/lib/forms";
import { canCommentOnTask, canPlanProject, canWorkOnTask, type Viewer } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

// Deliverables (the SOW checklist) and their tasks. The project's manager (and HR, admins) plan them; a task's
// assignee works on it. A due date set at creation is part of making it; changing it later needs a reason, which
// goes into the history, so "you told me X" can always be checked.

async function planningProject(viewer: Viewer, projectId: string) {
  const loaded = await loadProject(viewer, projectId);
  if (!canPlanProject(viewer, loaded.access)) throw new GuardError("forbidden");
  return loaded.project;
}

/** Owners and assignees must be people on the project (or its manager). */
async function assertOnProject(tx: Tx, projectId: string, managerId: string | null, userId: string | null) {
  if (!userId || userId === managerId) return;
  const [row] = await tx.execute<{ ok: boolean }>(
    sql`select exists (select 1 from assignments where project_id = ${projectId} and user_id = ${userId}) as ok`,
  ).then((r) => r.rows);
  if (!row?.ok) throw new GuardError("conflict", "That person isn't on this project. Ask HR to book them first.");
}

function dueChangeReason(beforeDue: string | null, afterDue: string | null, reason: string | null): string | null {
  if (beforeDue === afterDue || beforeDue === null) return null;
  if (!reason) throw new GuardError("conflict", "Say why the due date is changing. It goes into the history.");
  return reason;
}

const deliverableFields = {
  title: requiredText(LIMITS.title, "The deliverable"),
  description: optionalText(),
  ownerId: optionalId,
  dueDate: optionalDay,
};

export async function createDeliverable(form: FormData): Promise<ActionResult> {
  return formAction("createDeliverable", z.object({ projectId: id, ...deliverableFields }), form, async (data) => {
    const viewer = await requireViewer();
    const project = await planningProject(viewer, data.projectId);
    await db.transaction(async (tx) => {
      await assertOnProject(tx, project.id, project.managerId, data.ownerId);
      const [{ next }] = await tx.select({ next: sql<number>`coalesce(max(${deliverables.position}), 0) + 1` }).from(deliverables).where(eq(deliverables.projectId, project.id));
      const [row] = await tx.insert(deliverables).values({ ...data, position: next, createdById: viewer.userId }).returning({ id: deliverables.id });
      await record(tx, { actorId: viewer.userId, entityType: "deliverable", entityId: row.id, projectId: project.id, action: "created", summary: `Added deliverable "${data.title}"`, after: data });
    });
    return ok(undefined, "Deliverable added.");
  });
}

export async function updateDeliverable(form: FormData): Promise<ActionResult> {
  return formAction("updateDeliverable", z.object({ id, ...deliverableFields, reason: optionalText(LIMITS.text) }), form, async ({ id: deliverableId, reason, ...data }) => {
    const viewer = await requireViewer();
    const [before] = await db.select().from(deliverables).where(eq(deliverables.id, deliverableId));
    if (!before) throw new GuardError("not_found");
    const project = await planningProject(viewer, before.projectId);
    const why = dueChangeReason(before.dueDate, data.dueDate, reason);
    await db.transaction(async (tx) => {
      await assertOnProject(tx, project.id, project.managerId, data.ownerId);
      const change = diff(before, data);
      if (!change) return;
      await tx.update(deliverables).set(data).where(eq(deliverables.id, deliverableId));
      const moved = before.dueDate !== data.dueDate ? ` (due ${formatDay(before.dueDate)} → ${formatDay(data.dueDate)})` : "";
      await record(tx, { actorId: viewer.userId, entityType: "deliverable", entityId: deliverableId, projectId: project.id, action: "edited", summary: `Edited deliverable "${data.title}"${moved}`, reason: why, ...change });
    });
    return ok(undefined, "Saved.");
  });
}

/** Tick a deliverable done (only once every task under it is done), or reopen it. */
export async function setDeliverableDone(form: FormData): Promise<ActionResult> {
  return formAction("setDeliverableDone", z.object({ id, done: checkbox }), form, async ({ id: deliverableId, done }) => {
    const viewer = await requireViewer();
    const [before] = await db.select().from(deliverables).where(eq(deliverables.id, deliverableId));
    if (!before) throw new GuardError("not_found");
    const project = await planningProject(viewer, before.projectId);
    await db.transaction(async (tx) => {
      if (done) {
        const [{ open }] = await tx.select({ open: sql<number>`count(*)::int` }).from(tasks).where(and(eq(tasks.deliverableId, deliverableId), ne(tasks.status, "done")));
        if (open > 0) throw new GuardError("conflict", `${open} task(s) under "${before.title}" are still open. Finish them first.`);
        await tx.update(deliverables).set({ state: "done", doneAt: new Date(), doneById: viewer.userId, dueAtClose: before.dueDate }).where(eq(deliverables.id, deliverableId));
      } else {
        await tx.update(deliverables).set({ state: "open", doneAt: null, doneById: null, dueAtClose: null }).where(eq(deliverables.id, deliverableId));
      }
      await record(tx, {
        actorId: viewer.userId,
        entityType: "deliverable",
        entityId: deliverableId,
        projectId: project.id,
        action: done ? "done" : "reopened",
        summary: done ? `Ticked "${before.title}" as delivered` : `Reopened "${before.title}"`,
      });
    });
    return ok(undefined, done ? "Marked delivered." : "Reopened.");
  });
}

const taskFields = {
  title: requiredText(LIMITS.title, "The task"),
  description: optionalText(),
  assigneeId: optionalId,
  dueDate: optionalDay,
};

export async function createTask(form: FormData): Promise<ActionResult> {
  return formAction("createTask", z.object({ deliverableId: id, ...taskFields }), form, async ({ deliverableId, ...data }) => {
    const viewer = await requireViewer();
    const [deliverable] = await db.select().from(deliverables).where(eq(deliverables.id, deliverableId));
    if (!deliverable) throw new GuardError("not_found");
    const project = await planningProject(viewer, deliverable.projectId);
    await db.transaction(async (tx) => {
      await assertOnProject(tx, project.id, project.managerId, data.assigneeId);
      const [row] = await tx.insert(tasks).values({ ...data, deliverableId, projectId: project.id, createdById: viewer.userId }).returning({ id: tasks.id });
      // A new task under a delivered deliverable opens it again.
      if (deliverable.state === "done") {
        await tx.update(deliverables).set({ state: "open", doneAt: null, doneById: null, dueAtClose: null }).where(eq(deliverables.id, deliverableId));
      }
      await record(tx, { actorId: viewer.userId, entityType: "task", entityId: row.id, projectId: project.id, action: "created", summary: `Added task "${data.title}" under "${deliverable.title}"`, after: data });
    });
    return ok(undefined, "Task added.");
  });
}

async function loadTaskFor(viewer: Viewer, taskId: string, tx: Tx | typeof db = db) {
  const [task] = await tx.select().from(tasks).where(eq(tasks.id, taskId));
  if (!task) throw new GuardError("not_found");
  const { project, access } = await loadProject(viewer, task.projectId);
  return { task, project, access };
}

export async function updateTask(form: FormData): Promise<ActionResult> {
  return formAction("updateTask", z.object({ id, ...taskFields, reason: optionalText(LIMITS.text) }), form, async ({ id: taskId, reason, ...data }) => {
    const viewer = await requireViewer();
    const { task: before, project, access } = await loadTaskFor(viewer, taskId);
    if (!canPlanProject(viewer, access)) throw new GuardError("forbidden");
    const why = dueChangeReason(before.dueDate, data.dueDate, reason);
    await db.transaction(async (tx) => {
      await assertOnProject(tx, project.id, project.managerId, data.assigneeId);
      const change = diff(before, data);
      if (!change) return;
      await tx.update(tasks).set(data).where(eq(tasks.id, taskId));
      const moved = before.dueDate !== data.dueDate ? ` (due ${formatDay(before.dueDate)} → ${formatDay(data.dueDate)})` : "";
      await record(tx, { actorId: viewer.userId, entityType: "task", entityId: taskId, projectId: project.id, action: "edited", summary: `Edited task "${data.title}"${moved}`, reason: why, ...change });
    });
    return ok(undefined, "Saved.");
  });
}

export async function setTaskStatus(form: FormData): Promise<ActionResult> {
  const schema = z.object({ id, status: z.enum(TASK_STATUSES), blockedReason: optionalText(LIMITS.text) });
  return formAction("setTaskStatus", schema, form, async ({ id: taskId, status, blockedReason }) => {
    const viewer = await requireViewer();
    const { task: before, project, access } = await loadTaskFor(viewer, taskId);
    if (!canWorkOnTask(viewer, access, before)) throw new GuardError("forbidden");
    if (before.status === status) return ok(undefined);
    if (status === "blocked" && !blockedReason) throw new GuardError("conflict", "Say what is blocking it.");
    const next = statusChange(before, status, new Date());
    await db.transaction(async (tx) => {
      await tx
        .update(tasks)
        .set({ ...next, blockedReason: status === "blocked" ? blockedReason : null })
        .where(eq(tasks.id, taskId));
      // Reopening a task under a delivered deliverable opens the deliverable again.
      if (before.status === "done") {
        await tx.update(deliverables).set({ state: "open", doneAt: null, doneById: null, dueAtClose: null }).where(and(eq(deliverables.id, before.deliverableId), eq(deliverables.state, "done")));
      }
      await record(tx, {
        actorId: viewer.userId,
        entityType: "task",
        entityId: taskId,
        projectId: project.id,
        action: "status",
        summary: `Moved "${before.title}" from ${TASK_STATUS_LABEL[before.status]} to ${TASK_STATUS_LABEL[status]}`,
        reason: status === "blocked" ? blockedReason : null,
        before: { status: before.status },
        after: { status },
      });
    });
    return ok(undefined, `Moved to ${TASK_STATUS_LABEL[status]}.`);
  });
}

export async function addStep(form: FormData): Promise<ActionResult> {
  return formAction("addStep", z.object({ taskId: id, label: requiredText(LIMITS.title, "The step") }), form, async ({ taskId, label }) => {
    const viewer = await requireViewer();
    const { task, project, access } = await loadTaskFor(viewer, taskId);
    if (!canWorkOnTask(viewer, access, task)) throw new GuardError("forbidden");
    await db.transaction(async (tx) => {
      const [{ next }] = await tx.select({ next: sql<number>`coalesce(max(${taskSteps.position}), 0) + 1` }).from(taskSteps).where(eq(taskSteps.taskId, taskId));
      await tx.insert(taskSteps).values({ taskId, label, position: next });
      await record(tx, { actorId: viewer.userId, entityType: "task", entityId: taskId, projectId: project.id, action: "step_added", summary: `Added step "${label}" to "${task.title}"` });
    });
    return ok(undefined);
  });
}

export async function toggleStep(form: FormData): Promise<ActionResult> {
  return formAction("toggleStep", z.object({ id, done: checkbox }), form, async ({ id: stepId, done }) => {
    const viewer = await requireViewer();
    const [step] = await db.select().from(taskSteps).where(eq(taskSteps.id, stepId));
    if (!step) throw new GuardError("not_found");
    const { task, project, access } = await loadTaskFor(viewer, step.taskId);
    if (!canWorkOnTask(viewer, access, task)) throw new GuardError("forbidden");
    await db.transaction(async (tx) => {
      await tx.update(taskSteps).set({ done }).where(eq(taskSteps.id, stepId));
      await record(tx, { actorId: viewer.userId, entityType: "task", entityId: task.id, projectId: project.id, action: "step", summary: `${done ? "Ticked" : "Unticked"} step "${step.label}" on "${task.title}"` });
    });
    return ok(undefined);
  });
}

export async function addComment(form: FormData): Promise<ActionResult> {
  return formAction("addComment", z.object({ taskId: id, body: requiredText(LIMITS.comment, "The comment") }), form, async ({ taskId, body }) => {
    const viewer = await requireViewer();
    const { task, project, access } = await loadTaskFor(viewer, taskId);
    if (!canCommentOnTask(viewer, access)) throw new GuardError("forbidden");
    await db.transaction(async (tx) => {
      const [row] = await tx.insert(comments).values({ taskId, body, authorId: viewer.userId }).returning({ id: comments.id });
      await record(tx, { actorId: viewer.userId, entityType: "task", entityId: task.id, projectId: project.id, action: "commented", summary: `Commented on "${task.title}"`, after: { commentId: row.id, body } });
    });
    return ok(undefined, "Comment posted.");
  });
}

