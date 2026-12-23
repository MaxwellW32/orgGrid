import { createHmac, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { isTestEmail, TEST_PERSONAS, type TestPersona } from "@/lib/test-mode";

/**
 * A Better Auth session for one of the seeded test personas, written straight into the sessions table, and the
 * cookie that carries it. Used by test mode (/api/test-login) and the demo sign-in (actions/demo-login.ts), which
 * check that they are switched on first (lib/test-mode.ts). Refuses anything but an @orggrid.test account.
 */

const COOKIE = "better-auth.session_token";

/** Better Auth's own rule: on an https origin the cookie is __Secure- prefixed and secure. */
function secureOrigin(): boolean {
  return (process.env.BETTER_AUTH_URL ?? "").startsWith("https://");
}

export function sessionCookieName(): string {
  return secureOrigin() ? `__Secure-${COOKIE}` : COOKIE;
}

/** The token, a dot, and a base64 HMAC-SHA256 of the token under the auth secret: what Better Auth expects. */
function signed(token: string): string {
  const signature = createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(token).digest("base64");
  return `${token}.${signature}`;
}

export type TestSession =
  | { ok: true; name: string; value: string; options: { httpOnly: true; secure: boolean; sameSite: "lax"; path: "/"; expires: Date } }
  | { ok: false; reason: "not_seeded" | "not_test_account" | "inactive" };

export async function createTestSession(persona: TestPersona, { hours, userAgent }: { hours: number; userAgent: string }): Promise<TestSession> {
  const [user] = await db
    .select({ id: users.id, email: users.email, active: users.active })
    .from(users)
    .where(eq(users.email, TEST_PERSONAS[persona].email));
  if (!user) return { ok: false, reason: "not_seeded" };
  if (!isTestEmail(user.email)) return { ok: false, reason: "not_test_account" };
  if (!user.active) return { ok: false, reason: "inactive" };

  const now = new Date();
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(now.getTime() + hours * 60 * 60 * 1000);
  await db.insert(sessions).values({ token, userId: user.id, expiresAt: expires, ipAddress: "", userAgent, createdAt: now, updatedAt: now });
  return { ok: true, name: sessionCookieName(), value: signed(token), options: { httpOnly: true, secure: secureOrigin(), sameSite: "lax", path: "/", expires } };
}

/** Ends the session a cookie value names (the token is the part before the dot), so switching accounts leaves none behind. */
export async function endSession(cookieValue: string | undefined): Promise<void> {
  const token = cookieValue?.split(".")[0];
  if (token) await db.delete(sessions).where(eq(sessions.token, token));
}
