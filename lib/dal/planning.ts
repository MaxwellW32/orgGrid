import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { db, type DbOrTx, type Tx } from "@/db";
import { aiDrafts, sowDocuments, staffingRequests } from "@/db/schema";
import { GuardError } from "@/lib/action-result";
import { deliverablesDraft, tasksDraft, teamDraft } from "@/lib/ai/plan";
import { textOfFile } from "@/lib/sow-text";

// Planning a project from its statement of work: what the contract says, and the suggestions still waiting on it.

/** The name a pasted statement of work is kept under. */
export const PASTED_SOW = "Statement of work.txt";

/** What the current statement of work says. A file uploaded before its text was kept is read now, once. */
export async function currentSowText(projectId: string): Promise<string | null> {
  const [doc] = await db.select({ id: sowDocuments.id, fileName: sowDocuments.fileName, text: sowDocuments.text }).from(sowDocuments).where(eq(sowDocuments.projectId, projectId)).orderBy(desc(sowDocuments.createdAt)).limit(1);
  if (!doc) return null;
  if (doc.text !== null) return doc.text || null;
  const [file] = await db.select({ data: sowDocuments.data }).from(sowDocuments).where(eq(sowDocuments.id, doc.id));
  // "" when there is nothing to read, so it isn't tried again on every visit.
  const text = (await textOfFile(doc.fileName, file.data)) ?? "";
  await db.update(sowDocuments).set({ text }).where(eq(sowDocuments.id, doc.id));
  return text || null;
}

export const DRAFTS = { deliverables: deliverablesDraft, team: teamDraft, tasks: tasksDraft } as const;
export type DraftKind = keyof typeof DRAFTS;
export type Draft<K extends DraftKind> = z.infer<(typeof DRAFTS)[K]>;

/** The project's waiting suggestions of one kind, by target. One this version can't read is as good as none. */
export async function draftsOf<K extends DraftKind>(projectId: string, kind: K): Promise<Map<string, Draft<K>>> {
  const rows = await db.select({ targetId: aiDrafts.targetId, payload: aiDrafts.payload }).from(aiDrafts).where(and(eq(aiDrafts.projectId, projectId), eq(aiDrafts.kind, kind)));
  return new Map(
    rows.flatMap((row) => {
      const parsed = DRAFTS[kind].safeParse(row.payload);
      return parsed.success ? [[row.targetId, parsed.data as Draft<K>] as const] : [];
    }),
  );
}

/** Keeps what is left of a set of suggestions; none left clears it. */
export async function putDraft<K extends DraftKind>(tx: DbOrTx, o: { projectId: string; kind: K; targetId?: string; draft: Draft<K>; userId: string }): Promise<void> {
  const target = { projectId: o.projectId, kind: o.kind, targetId: o.targetId ?? "" };
  const empty = o.draft.items.length === 0 && !("gaps" in o.draft && o.draft.gaps.length > 0);
  if (empty) {
    await tx.delete(aiDrafts).where(and(eq(aiDrafts.projectId, target.projectId), eq(aiDrafts.kind, target.kind), eq(aiDrafts.targetId, target.targetId)));
    return;
  }
  await tx
    .insert(aiDrafts)
    .values({ ...target, payload: o.draft, createdById: o.userId })
    .onConflictDoUpdate({ target: [aiDrafts.projectId, aiDrafts.kind, aiDrafts.targetId], set: { payload: o.draft, updatedAt: new Date() } });
}

/** Who is already being asked for on this project. */
export async function pendingRequestsFor(projectId: string): Promise<string[]> {
  const rows = await db.select({ userId: staffingRequests.userId }).from(staffingRequests).where(and(eq(staffingRequests.projectId, projectId), eq(staffingRequests.status, "pending")));
  return rows.map((r) => r.userId);
}

/** Owners and assignees must be people on the project (or its manager). */
export async function assertOnProject(tx: Tx, projectId: string, managerId: string | null, userId: string | null) {
  if (!userId || userId === managerId) return;
  const [row] = await tx.execute<{ ok: boolean }>(sql`select exists (select 1 from assignments where project_id = ${projectId} and user_id = ${userId}) as ok`).then((r) => r.rows);
  if (!row?.ok) throw new GuardError("conflict", "That person isn't on this project. Ask HR to book them first.");
}
