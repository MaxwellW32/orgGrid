"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { deliverables, tasks } from "@/db/schema";
import { GuardError, ok, runAction, type ActionResult } from "@/lib/action-result";
import { deliverableDraft, deliverablesDraft, subtaskDraft, taskDraft, tasksDraft } from "@/lib/ai/plan";
import { LIMITS } from "@/lib/constants";
import { record } from "@/lib/dal/audit";
import { assertOnProject, DRAFTS, putDraft } from "@/lib/dal/planning";
import { getTask } from "@/lib/dal/delivery";
import { loadProject } from "@/lib/dal/projects";
import { id, requiredText } from "@/lib/forms";
import { canPlanProject, canWorkOnTask } from "@/lib/permissions";
import { textOfFile } from "@/lib/sow-text";
import { requireViewer } from "@/lib/viewer";

// Adding what AI suggested, once someone has looked at it and changed what they wanted. Several at a time, all or none.
// The history says it was a suggestion. `rest` is what is still waiting, saved with them so nothing is offered twice.

const SUGGESTED = " (suggested by AI)";
const title = requiredText(LIMITS.title, "A name");
const orNull = (value: string) => value.trim() || null;

async function planner(projectId: string) {
  const viewer = await requireViewer();
  const { project, access } = await loadProject(viewer, projectId);
  if (!canPlanProject(viewer, access)) throw new GuardError("forbidden");
  return { viewer, project };
}

async function run<S extends z.ZodType, T>(name: string, schema: S, input: unknown, work: (data: z.infer<S>) => Promise<ActionResult<T>>) {
  const result = await runAction(name, schema, input, work);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function addDeliverables(input: unknown): Promise<ActionResult> {
  const schema = z.object({ projectId: id, items: z.array(deliverableDraft.extend({ title })).min(1).max(60), rest: deliverablesDraft });
  return run("addDeliverables", schema, input, async ({ projectId, items, rest }) => {
    const { viewer, project } = await planner(projectId);
    await db.transaction(async (tx) => {
      const [{ last }] = await tx.select({ last: sql<number>`coalesce(max(${deliverables.position}), 0)::int` }).from(deliverables).where(eq(deliverables.projectId, project.id));
      for (const [i, item] of items.entries()) {
        const data = { projectId: project.id, title: item.title, description: orNull(item.description), dueDate: item.dueDate || null };
        const [row] = await tx.insert(deliverables).values({ ...data, position: last + 1 + i, createdById: viewer.userId }).returning({ id: deliverables.id });
        await record(tx, { actorId: viewer.userId, entityType: "deliverable", entityId: row.id, projectId: project.id, action: "created", summary: `Added deliverable "${data.title}"${SUGGESTED}`, after: data });
      }
      await putDraft(tx, { projectId: project.id, kind: "deliverables", draft: rest, userId: viewer.userId });
    });
    return ok(undefined, items.length === 1 ? "Deliverable added." : `${items.length} deliverables added.`);
  });
}

/** A deliverable's owner and tasks. `items` can be empty: only the owner then. */
export async function addTasks(input: unknown): Promise<ActionResult> {
  const schema = z.object({ deliverableId: id, ownerId: z.string().max(64), items: z.array(taskDraft.extend({ title, description: requiredText(LIMITS.text, "The description") })).max(40), rest: tasksDraft });
  return run("addTasks", schema, input, async ({ deliverableId, ownerId, items, rest }) => {
    const [deliverable] = await db.select().from(deliverables).where(eq(deliverables.id, deliverableId));
    if (!deliverable) throw new GuardError("not_found");
    const { viewer, project } = await planner(deliverable.projectId);
    if (deliverable.state === "done") throw new GuardError("conflict", "This was already delivered. Reopen it before adding tasks.");
    const owner = orNull(ownerId);
    await db.transaction(async (tx) => {
      if (owner && owner !== deliverable.ownerId) {
        await assertOnProject(tx, project.id, project.managerId, owner);
        await tx.update(deliverables).set({ ownerId: owner }).where(eq(deliverables.id, deliverableId));
        await record(tx, { actorId: viewer.userId, entityType: "deliverable", entityId: deliverableId, projectId: project.id, action: "edited", summary: `Set the owner of "${deliverable.title}"`, before: { ownerId: deliverable.ownerId }, after: { ownerId: owner } });
      }
      const [{ last }] = await tx.select({ last: sql<number>`coalesce(max(${tasks.position}), 0)::int` }).from(tasks).where(eq(tasks.deliverableId, deliverableId));
      for (const [i, item] of items.entries()) {
        const data = { title: item.title, description: orNull(item.description), assigneeId: orNull(item.assigneeId), dueDate: item.dueDate || null };
        await assertOnProject(tx, project.id, project.managerId, data.assigneeId);
        const [row] = await tx.insert(tasks).values({ ...data, deliverableId, projectId: project.id, position: last + 1 + i, createdById: viewer.userId }).returning({ id: tasks.id });
        await record(tx, { actorId: viewer.userId, entityType: "task", entityId: row.id, projectId: project.id, action: "created", summary: `Added task "${data.title}" under "${deliverable.title}"${SUGGESTED}`, after: data });
      }
      await putDraft(tx, { projectId: project.id, kind: "tasks", targetId: deliverableId, draft: rest, userId: viewer.userId });
    });
    return ok(undefined, items.length === 0 ? "Owner saved." : items.length === 1 ? "Task added." : `${items.length} tasks added.`);
  });
}

/** Subtasks for whoever is doing the task, or for its assignee when someone who plans the project adds them. */
export async function addSubtasks(input: unknown): Promise<ActionResult> {
  const schema = z.object({ taskId: id, items: z.array(subtaskDraft.extend({ title })).min(1).max(20) });
  return run("addSubtasks", schema, input, async ({ taskId, items }) => {
    const viewer = await requireViewer();
    const parent = await getTask(taskId);
    const { project, access } = await loadProject(viewer, parent.projectId);
    if (!canWorkOnTask(viewer, access, parent)) throw new GuardError("forbidden");
    if (parent.parentTaskId) throw new GuardError("conflict", "A subtask can't have subtasks of its own.");
    const assigneeId = canPlanProject(viewer, access) ? parent.assigneeId : viewer.userId;
    await db.transaction(async (tx) => {
      const [now] = await tx.select({ status: tasks.status }).from(tasks).where(eq(tasks.id, taskId)).for("update");
      if (now?.status === "done") throw new GuardError("conflict", "This task is done. Reopen it before adding a subtask.");
      for (const [i, item] of items.entries()) {
        const data = { title: item.title, description: orNull(item.description), assigneeId, dueDate: item.dueDate || null };
        const [row] = await tx.insert(tasks).values({ ...data, parentTaskId: taskId, deliverableId: parent.deliverableId, projectId: project.id, position: i + 1, createdById: viewer.userId }).returning({ id: tasks.id });
        await record(tx, { actorId: viewer.userId, entityType: "task", entityId: row.id, projectId: project.id, action: "created", summary: `Added subtask "${data.title}" to "${parent.title}"${SUGGESTED}`, after: { ...data, parentTaskId: taskId } });
      }
    });
    return ok(undefined, items.length === 1 ? "Subtask added." : `${items.length} subtasks added.`);
  });
}

/** Keeps edits to suggestions, and what was skipped, for next time. */
export async function saveDraft(input: unknown): Promise<ActionResult> {
  const kinds = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("deliverables"), draft: DRAFTS.deliverables }),
    z.object({ kind: z.literal("team"), draft: DRAFTS.team }),
    z.object({ kind: z.literal("tasks"), draft: DRAFTS.tasks }),
  ]);
  return runAction("saveDraft", z.object({ projectId: id, targetId: z.string().max(64).default("") }).and(kinds), input, async (data) => {
    const { viewer, project } = await planner(data.projectId);
    await putDraft(db, { projectId: project.id, kind: data.kind, targetId: data.targetId, draft: data.draft, userId: viewer.userId });
    return ok(undefined);
  });
}

/** What a chosen file says, to look at before it is saved. Nothing is kept. */
export async function readSowFile(form: FormData): Promise<ActionResult<{ text: string }>> {
  return runAction("readSowFile", z.object({ sow: z.instanceof(File) }), { sow: form.get("sow") }, async ({ sow }) => {
    await requireViewer();
    if (sow.size > LIMITS.sowBytes) throw new GuardError("conflict", "The file is over 10 MB.");
    const text = await textOfFile(sow.name, Buffer.from(await sow.arrayBuffer()));
    if (!text) throw new GuardError("conflict", /\.doc$/i.test(sow.name) ? "Old Word files (.doc) can't be read. Save it as .docx, or paste the text." : "No text could be read from this file. It may be a scan. The file will still be kept: paste the text below.");
    if (text.length > LIMITS.sowText) throw new GuardError("conflict", "This is too long to read in full. The file will still be kept: paste the main part below.");
    return ok({ text });
  });
}
