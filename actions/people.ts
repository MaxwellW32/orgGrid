"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { accounts, sessions, skills, userSkills, users } from "@/db/schema";
import { GuardError, ok, runAction, type ActionResult } from "@/lib/action-result";
import { LIMITS, ROLES, SKILL_LEVELS } from "@/lib/constants";
import { diff, record } from "@/lib/dal/audit";
import { checkbox, formAction, id, optionalId, optionalText, requiredText } from "@/lib/forms";
import { INVITE_PROBLEM, sendInvite, type InviteOutcome } from "@/lib/invite";
import { PEOPLE_LIST_MAX, readPeopleList } from "@/lib/people-list";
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

/**
 * An admin gives someone a login: they can then sign in with Google or an email link at that address. Both prove the
 * address is theirs, and there are no passwords, so it counts as verified from the start: otherwise Better Auth would
 * refuse Google until they had used an email link once.
 */
export async function createPerson(form: FormData): Promise<ActionResult<{ id: string }>> {
  return formAction("createPerson", z.object({ ...personFields, invite: checkbox }), form, async ({ invite, ...data }) => {
    const viewer = await requireAllowed(canAdminister);
    if (await emailTaken(data.email)) throw new GuardError("conflict", "Someone already has that email address.");
    const created = await db.transaction(async (tx) => {
      const [person] = await tx.insert(users).values({ ...data, id: crypto.randomUUID(), emailVerified: true }).returning({ id: users.id });
      await record(tx, { actorId: viewer.userId, entityType: "user", entityId: person.id, action: "created", summary: `Added ${data.name} (${data.role})`, after: data });
      return person;
    });
    if (!invite) return ok({ id: created.id }, `${data.name} can now sign in with ${data.email}.`);
    const outcome = await sendInvite({ id: created.id, ...data }, viewer);
    return ok({ id: created.id }, outcome === "sent" ? `${data.name} is added. We emailed them an invite.` : `${data.name} is added. ${INVITE_PROBLEM[outcome]}`);
  });
}

/** A pasted list, read as the pop-up showed it (lib/people-list.ts). Whoever is here already is left as they are. */
export async function createPeople(input: { text: string; role: string }): Promise<ActionResult<{ ids: string[] }>> {
  const result = await runAction("createPeople", z.object({ text: z.string().max(50_000, "That list is too long. Add it in parts."), role: z.enum(ROLES) }), input, async ({ text, role }) => {
    const viewer = await requireAllowed(canAdminister);
    const { people } = readPeopleList(text, role);
    if (people.length === 0) throw new GuardError("conflict", "There is nobody to add in that list.");
    if (people.length > PEOPLE_LIST_MAX) throw new GuardError("conflict", `Add at most ${PEOPLE_LIST_MAX} people at a time.`);
    const ids = await db.transaction(async (tx) => {
      const here = await tx.select({ email: sql<string>`lower(${users.email})` }).from(users).where(inArray(sql`lower(${users.email})`, people.map((p) => p.email)));
      const taken = new Set(here.map((r) => r.email));
      const added: string[] = [];
      for (const person of people) {
        if (taken.has(person.email)) continue;
        const [row] = await tx.insert(users).values({ ...person, id: crypto.randomUUID(), emailVerified: true }).onConflictDoNothing().returning({ id: users.id });
        if (!row) continue;
        await record(tx, { actorId: viewer.userId, entityType: "user", entityId: row.id, action: "created", summary: `Added ${person.name} (${person.role}) from a list`, after: person });
        added.push(row.id);
      }
      return added;
    });
    if (ids.length === 0) throw new GuardError("conflict", "Everyone in that list is here already.");
    return ok({ ids });
  });
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/** How many one request sends: the pop-up asks again for the rest, so a long list never runs out of time. */
const INVITES_AT_ONCE = 5;

/** Emails an invite to people who haven't signed in yet. */
export async function sendInvites(input: { ids: string[] }): Promise<ActionResult<{ outcomes: InviteOutcome[] }>> {
  const result = await runAction("sendInvites", z.object({ ids: z.array(id).min(1).max(INVITES_AT_ONCE) }), input, async ({ ids }) => {
    const viewer = await requireAllowed(canAdminister);
    const people = await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(and(inArray(users.id, ids), eq(users.active, true)));
    if (people.length === 0) throw new GuardError("not_found");
    return ok({ outcomes: await Promise.all(people.map((person) => sendInvite(person, viewer))) });
  });
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function updatePerson(form: FormData): Promise<ActionResult> {
  return formAction("updatePerson", z.object({ id, ...personFields }), form, async ({ id: userId, ...data }) => {
    const viewer = await requireAllowed(canAdminister);
    if (data.reportsToId === userId) throw new GuardError("conflict", "Someone can't report to themselves.");
    if (await emailTaken(data.email, userId)) throw new GuardError("conflict", "Someone already has that email address.");
    if (userId === viewer.userId && data.role !== "admin") throw new GuardError("conflict", "You can't take away your own admin role.");
    const reinvite = await db.transaction(async (tx) => {
      const [before] = await tx.select().from(users).where(eq(users.id, userId));
      if (!before) throw new GuardError("not_found");
      const change = diff(before, data);
      if (!change) return false;
      const moved = before.email.toLowerCase() !== data.email;
      await tx.update(users).set({ ...data, ...(moved ? { emailVerified: true, ...(userId === viewer.userId ? {} : { invitedAt: null, joinedAt: null }) } : {}) }).where(eq(users.id, userId));
      if (moved) {
        // The old address opens nothing any more: neither the Google account linked to it nor where it is signed in.
        await tx.delete(accounts).where(eq(accounts.userId, userId));
        if (userId !== viewer.userId) await tx.delete(sessions).where(eq(sessions.userId, userId));
      }
      await record(tx, { actorId: viewer.userId, entityType: "user", entityId: userId, action: "edited", summary: `Edited ${data.name}`, ...change });
      return moved && before.active && userId !== viewer.userId;
    });
    return ok(undefined, reinvite ? "Saved. They sign in with the new address now: invite them again from the Admin page." : "Saved.");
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
