import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { users } from "@/db/schema";
import { GuardError } from "@/lib/action-result";
import { auth } from "@/lib/auth";
import type { Viewer } from "@/lib/permissions";

// Who is asking. Resolved once per request (React cache) from Better Auth's session and our users row (role,
// active), and handed to every DAL function and action.

const getSession = cache(async () => auth.api.getSession({ headers: await headers(), query: { disableRefresh: true, disableCookieCache: true } }));

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const result = await getSession();
  if (!result) return null;
  const [row] = await db
    .select({ id: users.id, role: users.role, name: users.name, email: users.email, active: users.active })
    .from(users)
    .where(eq(users.id, result.user.id));
  if (!row || !row.active) return null;
  return { userId: row.id, role: row.role, name: row.name, email: row.email };
});

/** Tells one sign-in from the next (when this one happened), for what should happen once after signing in. */
export async function signInKey(): Promise<string> {
  const result = await getSession();
  return result ? String(new Date(result.session.createdAt).getTime()) : "";
}

/** Signed in, or a redirect to /login that comes back to the page the visitor was on (proxy.ts stamps it). */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer) return viewer;
  const path = (await headers()).get("x-orggrid-path");
  if (path === null || path === "" || path.includes("[")) throw new GuardError("unauthorized");
  if (path === "/login" || path.startsWith("/login?")) redirect(path);
  redirect(`/login?callbackUrl=${encodeURIComponent(path)}`);
}

/** For actions: the viewer, and a refusal unless the check passes. */
export async function requireAllowed(check: (viewer: Viewer) => boolean): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!check(viewer)) throw new GuardError("forbidden");
  return viewer;
}
