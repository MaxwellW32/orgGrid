import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { record } from "@/lib/dal/audit";
import { errorFields, log } from "@/lib/log";
import { sendMail } from "@/lib/mail";
import { inviteEmail } from "@/lib/mail/templates";
import type { Viewer } from "@/lib/permissions";
import { isTestEmail } from "@/lib/test-mode";

/** `off`: this server has no email account. `test`: to or from a test account. `failed`: the mail server refused. */
export type InviteOutcome = "sent" | "off" | "test" | "failed";

/**
 * Tells someone they were added, with a button to the sign-in page. There is nothing secret in it and it never runs out:
 * what lets them in is that an admin added their address, and Google or an emailed link proves it is theirs.
 */
export async function sendInvite(person: { id: string; name: string; email: string }, viewer: Viewer): Promise<InviteOutcome> {
  // Anyone who can open staging can be its test admin (lib/test-mode.ts), who must not be able to email strangers.
  if (isTestEmail(person.email) || (isTestEmail(viewer.email) && process.env.NODE_ENV === "production")) return "test";
  try {
    const url = `${(process.env.BETTER_AUTH_URL ?? "http://localhost:3020").replace(/\/+$/, "")}/login`;
    if (!(await sendMail(inviteEmail({ to: person.email, name: person.name, invitedBy: viewer.name, url })))) return "off";
  } catch (error) {
    log.error("invite.failed", errorFields(error));
    return "failed";
  }
  await db.transaction(async (tx) => {
    // `emailVerified` as in createPerson (actions/people.ts), for people added before it was set there.
    await tx.update(users).set({ invitedAt: new Date(), emailVerified: true }).where(eq(users.id, person.id));
    await record(tx, { actorId: viewer.userId, entityType: "user", entityId: person.id, action: "invited", summary: `Emailed ${person.name} an invite` });
  });
  return "sent";
}

/** Why an invite didn't go out, for the admin who pressed the button. */
export const INVITE_PROBLEM: Record<Exclude<InviteOutcome, "sent">, string> = {
  off: "No invite was sent: email isn't set up on this server.",
  test: "No invite was sent: test accounts don't send or get real emails.",
  failed: "The invite didn't go out. Try again from the Admin page.",
};
