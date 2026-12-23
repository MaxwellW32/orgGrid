"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { sessions, skills, userSkills, users } from "@/db/schema";
import { GuardError, ok, type ActionResult } from "@/lib/action-result";
import { LIMITS, ROLES, SKILL_LEVELS } from "@/lib/constants";
import { diff, record } from "@/lib/dal/audit";
import { checkbox, formAction, id, optionalId, optionalText, requiredText } from "@/lib/forms";
import { canAdminister, canEditSkillsOf } from "@/lib/permissions";
import { requireAllowed, requireViewer } from "@/lib/viewer";

// People (admin: accounts, roles, reporting lines), their skills (themselves, HR, admin) and the skills catalogue
// (admin).

const personFields = {
  name: requiredText(LIMITS.name, "The name"),
  email: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.email("Enter a valid email address.").max(LIMITS.name)),
  role: z.enum(ROLES),
  title: optionalText(LIMITS.name),
  department: optionalText(LIMITS.name),
  location: optionalText(LIMITS.name),
  phone: optionalText(LIMITS.name),
  reportsToId: optionalId,
};

async function emailTaken(email: string, except?: string) {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(sql`lower(${users.email})`, email));
  return Boolean(row && row.id !== except);
}

/** An admin gives someone a login: they can then sign in with Google or an email link at that address. */
export async function createPerson(form: FormData): Promise<ActionResult<{ id: string }>> {
  return formAction("createPerson", z.object(personFields), form, async (data) => {
    const viewer = await requireAllowed(canAdminister);
    if (await emailTaken(data.email)) throw new GuardError("conflict", "Someone already has that email address.");
    const created = await db.transaction(async (tx) => {
      const [person] = await tx.insert(users).values({ ...data, id: crypto.randomUUID() }).returning({ id: users.id });
      await record(tx, { actorId: viewer.userId, entityType: "user", entityId: person.id, action: "created", summary: `Added ${data.name} (${data.role})`, after: data });
      return person;
    });
    return ok({ id: created.id }, `${data.name} can now sign in with ${data.email}.`);
  });
}

export async function updatePerson(form: FormData): Promise<ActionResult> {
  return formAction("updatePerson", z.object({ id, ...personFields }), form, async ({ id: userId, ...data }) => {
    const viewer = await requireAllowed(canAdminister);
    if (data.reportsToId === userId) throw new GuardError("conflict", "Someone can't report to themselves.");
    if (await emailTaken(data.email, userId)) throw new GuardError("conflict", "Someone already has that email address.");
    if (userId === viewer.userId && data.role !== "admin") throw new GuardError("conflict", "You can't take away your own admin role.");
    await db.transaction(async (tx) => {
      const [before] = await tx.select().from(users).where(eq(users.id, userId));
      if (!before) throw new GuardError("not_found");
      const change = diff(before, data);
      if (!change) return;
      await tx.update(users).set(data).where(eq(users.id, userId));
      await record(tx, { actorId: viewer.userId, entityType: "user", entityId: userId, action: "edited", summary: `Edited ${data.name}`, ...change });
    });
    return ok(undefined, "Saved.");
  });
}

/** Someone who left: signed out everywhere, kept in history, no longer bookable. */
export async function setPersonActive(form: FormData): Promise<ActionResult> {
  return formAction("setPersonActive", z.object({ id, active: checkbox }), form, async ({ id: userId, active }) => {
    const viewer = await requireAllowed(canAdminister);
    if (userId === viewer.userId) throw new GuardError("conflict", "You can't deactivate yourself.");
    await db.transaction(async (tx) => {
      const [person] = await tx.update(users).set({ active }).where(eq(users.id, userId)).returning({ name: users.name });
      if (!person) throw new GuardError("not_found");
      if (!active) await tx.delete(sessions).where(eq(sessions.userId, userId));
      await record(tx, { actorId: viewer.userId, entityType: "user", entityId: userId, action: active ? "reactivated" : "deactivated", summary: `${active ? "Reactivated" : "Deactivated"} ${person.name}` });
    });
    return ok(undefined, active ? "Reactivated." : "Deactivated: they can no longer sign in.");
  });
}

export async function setSkill(form: FormData): Promise<ActionResult> {
  return formAction("setSkill", z.object({ userId: id, skillId: id, level: z.enum(SKILL_LEVELS) }), form, async ({ userId, skillId, level }) => {
    const viewer = await requireViewer();
    if (!canEditSkillsOf(viewer, userId)) throw new GuardError("forbidden");
    await db.transaction(async (tx) => {
      const [skill] = await tx.select({ name: skills.name }).from(skills).where(eq(skills.id, skillId));
      const [person] = await tx.select({ name: users.name }).from(users).where(eq(users.id, userId));
      if (!skill || !person) throw new GuardError("not_found");
      await tx.insert(userSkills).values({ userId, skillId, level }).onConflictDoUpdate({ target: [userSkills.userId, userSkills.skillId], set: { level } });
      await record(tx, { actorId: viewer.userId, entityType: "user", entityId: userId, action: "skill", summary: `Set ${person.name}'s ${skill.name} to ${level}` });
    });
    return ok(undefined, "Skill saved.");
  });
}

export async function removeSkill(form: FormData): Promise<ActionResult> {
  return formAction("removeSkill", z.object({ userId: id, skillId: id }), form, async ({ userId, skillId }) => {
    const viewer = await requireViewer();
    if (!canEditSkillsOf(viewer, userId)) throw new GuardError("forbidden");
    await db.transaction(async (tx) => {
      const [skill] = await tx.select({ name: skills.name }).from(skills).where(eq(skills.id, skillId));
      const [person] = await tx.select({ name: users.name }).from(users).where(eq(users.id, userId));
      await tx.delete(userSkills).where(and(eq(userSkills.userId, userId), eq(userSkills.skillId, skillId)));
      await record(tx, { actorId: viewer.userId, entityType: "user", entityId: userId, action: "skill_removed", summary: `Removed ${skill?.name ?? "a skill"} from ${person?.name ?? "someone"}` });
    });
    return ok(undefined, "Skill removed.");
  });
}

export async function createSkill(form: FormData): Promise<ActionResult> {
  return formAction("createSkill", z.object({ name: requiredText(LIMITS.name, "The skill"), category: optionalText(LIMITS.name) }), form, async (data) => {
    const viewer = await requireAllowed(canAdminister);
    const [existing] = await db.select({ name: skills.name }).from(skills).where(eq(sql`lower(${skills.name})`, data.name.toLowerCase()));
    if (existing) throw new GuardError("conflict", `${existing.name} is already in the catalogue.`);
    await db.transaction(async (tx) => {
      const [skill] = await tx.insert(skills).values(data).returning({ id: skills.id });
      await record(tx, { actorId: viewer.userId, entityType: "skill", entityId: skill.id, action: "created", summary: `Added skill ${data.name}` });
    });
    return ok(undefined, `${data.name} added.`);
  });
}

export async function renameSkill(form: FormData): Promise<ActionResult> {
  return formAction("renameSkill", z.object({ id, name: requiredText(LIMITS.name, "The skill"), category: optionalText(LIMITS.name) }), form, async ({ id: skillId, ...data }) => {
    const viewer = await requireAllowed(canAdminister);
    const [clash] = await db.select({ id: skills.id }).from(skills).where(eq(sql`lower(${skills.name})`, data.name.toLowerCase()));
    if (clash && clash.id !== skillId) throw new GuardError("conflict", "Another skill already has that name.");
    await db.transaction(async (tx) => {
      const [before] = await tx.select().from(skills).where(eq(skills.id, skillId));
      if (!before) throw new GuardError("not_found");
      const change = diff(before, data);
      if (!change) return;
      await tx.update(skills).set(data).where(eq(skills.id, skillId));
      await record(tx, { actorId: viewer.userId, entityType: "skill", entityId: skillId, action: "edited", summary: `Renamed skill ${before.name} to ${data.name}`, ...change });
    });
    return ok(undefined, "Saved.");
  });
}

export async function deleteSkill(form: FormData): Promise<ActionResult> {
  return formAction("deleteSkill", z.object({ id }), form, async ({ id: skillId }) => {
    const viewer = await requireAllowed(canAdminister);
    await db.transaction(async (tx) => {
      const [skill] = await tx.delete(skills).where(eq(skills.id, skillId)).returning({ name: skills.name });
      if (!skill) throw new GuardError("not_found");
      await record(tx, { actorId: viewer.userId, entityType: "skill", entityId: skillId, action: "deleted", summary: `Deleted skill ${skill.name} (and removed it from everyone who had it)` });
    });
    return ok(undefined, "Skill deleted.");
  });
}
