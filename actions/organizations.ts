"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { organizations, projects, sowDocuments } from "@/db/schema";
import { GuardError, ok, type ActionResult } from "@/lib/action-result";
import { LIMITS, type ProjectStatus } from "@/lib/constants";
import { diff, record } from "@/lib/dal/audit";
import { assertCapacity } from "@/lib/dal/bookings";
import { formAction, id, optionalDay, optionalId, optionalText, requiredDay, requiredText } from "@/lib/forms";
import { canManageClients } from "@/lib/permissions";
import { requireAllowed } from "@/lib/viewer";

// Organizations (clients) and their projects: HR and admins.

const orgFields = {
  name: requiredText(LIMITS.name, "The name"),
  industry: optionalText(LIMITS.name),
  contactName: optionalText(LIMITS.name),
  contactEmail: optionalText(LIMITS.name),
  notes: optionalText(),
};

export async function createOrganization(form: FormData): Promise<ActionResult<{ id: string }>> {
  return formAction("createOrganization", z.object(orgFields), form, async (data) => {
    const viewer = await requireAllowed(canManageClients);
    const created = await db.transaction(async (tx) => {
      const [org] = await tx.insert(organizations).values({ ...data, createdById: viewer.userId }).returning();
      await record(tx, { actorId: viewer.userId, entityType: "organization", entityId: org.id, action: "created", summary: `Added organization ${org.name}`, after: data });
      return org;
    });
    return ok({ id: created.id }, `${created.name} added.`);
  });
}

export async function updateOrganization(form: FormData): Promise<ActionResult> {
  return formAction("updateOrganization", z.object({ id, ...orgFields }), form, async ({ id: orgId, ...data }) => {
    const viewer = await requireAllowed(canManageClients);
    await db.transaction(async (tx) => {
      const [before] = await tx.select().from(organizations).where(eq(organizations.id, orgId));
      if (!before) throw new GuardError("not_found");
      const change = diff(before, data);
      if (!change) return;
      await tx.update(organizations).set(data).where(eq(organizations.id, orgId));
      await record(tx, { actorId: viewer.userId, entityType: "organization", entityId: orgId, action: "edited", summary: `Edited ${data.name}`, ...change });
    });
    return ok(undefined, "Saved.");
  });
}

const sowFile = z
  .instanceof(File)
  .nullable()
  .default(null)
  .transform((f) => (f && f.size > 0 ? f : null))
  .refine((f) => !f || f.size <= LIMITS.sowBytes, "The SOW file is over 10 MB.");

/** Stores the SOW in the database (it is the contract, so it lives with the rest of the record). */
async function saveSow(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], projectId: string, file: File, actorId: string, projectName: string) {
  const data = Buffer.from(await file.arrayBuffer());
  const [doc] = await tx
    .insert(sowDocuments)
    .values({ projectId, fileName: file.name.slice(0, 200), mimeType: file.type || "application/octet-stream", size: data.length, data, uploadedById: actorId })
    .returning({ id: sowDocuments.id });
  await record(tx, { actorId, entityType: "sow", entityId: doc.id, projectId, action: "uploaded", summary: `Uploaded the SOW for ${projectName}: ${file.name}` });
}

const projectFields = {
  name: requiredText(LIMITS.name, "The project name"),
  description: optionalText(),
  managerId: optionalId,
  startDate: requiredDay,
  endDate: optionalDay,
  status: z.enum(["planned", "active", "closed"]).default("active"),
};

function checkDates(data: { startDate: string; endDate: string | null }) {
  if (data.endDate && data.endDate < data.startDate) throw new GuardError("conflict", "The end date is before the start date.");
}

export async function createProject(form: FormData): Promise<ActionResult<{ id: string }>> {
  return formAction("createProject", z.object({ organizationId: id, ...projectFields, sow: sowFile }), form, async ({ sow, ...data }) => {
    const viewer = await requireAllowed(canManageClients);
    checkDates(data);
    const created = await db.transaction(async (tx) => {
      const [org] = await tx.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, data.organizationId));
      if (!org) throw new GuardError("not_found");
      const [project] = await tx.insert(projects).values({ ...data, createdById: viewer.userId }).returning();
      if (data.managerId && data.status !== "closed") {
        await assertCapacity(tx, data.managerId, { projectId: project.id, start: data.startDate, end: data.endDate });
      }
      await record(tx, {
        actorId: viewer.userId,
        entityType: "project",
        entityId: project.id,
        projectId: project.id,
        action: "created",
        summary: `Created project ${project.name} for ${org.name}`,
        after: { ...data },
      });
      if (sow) await saveSow(tx, project.id, sow, viewer.userId, project.name);
      return project;
    });
    return ok({ id: created.id }, `${created.name} created.`);
  });
}

export async function updateProject(form: FormData): Promise<ActionResult> {
  return formAction("updateProject", z.object({ id, ...projectFields }), form, async ({ id: projectId, ...data }) => {
    const viewer = await requireAllowed(canManageClients);
    checkDates(data);
    await db.transaction(async (tx) => {
      const [before] = await tx.select().from(projects).where(eq(projects.id, projectId));
      if (!before) throw new GuardError("not_found");
      const change = diff(before, data);
      if (!change) return;
      await tx.update(projects).set(data).where(eq(projects.id, projectId));
      // A new manager, new dates or reopening must still fit the manager's limit.
      if (data.managerId && data.status !== ("closed" satisfies ProjectStatus)) {
        await assertCapacity(tx, data.managerId, { projectId, start: data.startDate, end: data.endDate });
      }
      await record(tx, { actorId: viewer.userId, entityType: "project", entityId: projectId, projectId, action: "edited", summary: `Edited project ${data.name}`, ...change });
    });
    return ok(undefined, "Saved.");
  });
}

export async function uploadSow(form: FormData): Promise<ActionResult> {
  return formAction("uploadSow", z.object({ projectId: id, sow: sowFile }), form, async ({ projectId, sow }) => {
    const viewer = await requireAllowed(canManageClients);
    if (!sow) throw new GuardError("conflict", "Choose a file to upload.");
    await db.transaction(async (tx) => {
      const [project] = await tx.select({ name: projects.name }).from(projects).where(eq(projects.id, projectId));
      if (!project) throw new GuardError("not_found");
      await saveSow(tx, projectId, sow, viewer.userId, project.name);
    });
    return ok(undefined, "SOW uploaded.");
  });
}
