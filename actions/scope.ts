"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { id } from "@/lib/forms";
import { canPickScope } from "@/lib/permissions";
import { SCOPE_COOKIE, scopeCookie } from "@/lib/scope";
import { requireAllowed } from "@/lib/viewer";

const input = z.object({ clientId: id.nullable(), projectId: id.nullable() });

/** Sets the pickers at the top left. A view, not a change to anything, so it is not in the history; what it may show is checked when it is read. */
export async function pickScope(raw: z.input<typeof input>): Promise<void> {
  const scope = input.parse(raw);
  const viewer = await requireAllowed(canPickScope);
  (await cookies()).set(SCOPE_COOKIE, scopeCookie(viewer.userId, scope), { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}
