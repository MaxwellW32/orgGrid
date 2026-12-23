"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { safePath } from "@/lib/safe-path";
import { demoLoginEnabled, isTestPersona } from "@/lib/test-mode";
import { createTestSession, endSession, sessionCookieName } from "@/lib/test-session";

// The demo sign-in (rules in lib/test-mode.ts): sign in as one of the seeded test accounts with one click, from the
// login page. A plain form action: it ends in a redirect, so it works without JavaScript.

const SESSION_DAYS = 7;

export async function signInAsTestAccount(formData: FormData): Promise<void> {
  if (!demoLoginEnabled()) redirect("/login");
  const persona = String(formData.get("persona") ?? "");
  if (!isTestPersona(persona)) redirect("/login?error=demo_unknown");

  const session = await createTestSession(persona, { hours: SESSION_DAYS * 24, userAgent: "demo-sign-in" });
  if (!session.ok) redirect(`/login?error=demo_${session.reason}`);

  // Already signed in as someone else in this browser: end that session first, so none is left behind.
  const store = await cookies();
  await endSession(store.get(sessionCookieName())?.value);
  store.set(session.name, session.value, session.options);
  redirect(safePath(formData.get("to"), "/home"));
}
