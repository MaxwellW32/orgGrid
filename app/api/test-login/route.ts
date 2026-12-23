import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { safePath } from "@/lib/safe-path";
import { isTestEmail, isTestPersona, TEST_PERSONA_NAMES, TEST_PERSONAS, testModeEnabled } from "@/lib/test-mode";

const SESSION_HOURS = 12;
/** Better Auth's session cookie on http (development; production is https and never has test mode on). */
const SESSION_COOKIE = "better-auth.session_token";

const notFound = () => new NextResponse("Not found", { status: 404 });

function secretMatches(given: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(process.env.TEST_MODE_SECRET ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The cookie Better Auth expects: the token, a dot, and a base64 HMAC-SHA256 of the token under the auth secret. */
function signedSessionCookie(token: string): string {
  const signature = createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(token).digest("base64");
  return `${token}.${signature}`;
}

/**
 * Development-only sign-in for the seeded personas (rules in lib/test-mode.ts):
 *   GET /api/test-login?as=<persona>&secret=<TEST_MODE_SECRET>[&to=/path]
 */
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  if (!testModeEnabled() || !secretMatches(query.get("secret") ?? "")) return notFound();

  const as = query.get("as") ?? "";
  if (!isTestPersona(as)) return NextResponse.json({ error: `as must be one of: ${TEST_PERSONA_NAMES.join(", ")}` }, { status: 400 });

  const [user] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.email, TEST_PERSONAS[as].email));
  if (!user) return NextResponse.json({ error: "Test accounts are not seeded. Run: npm run db:seed" }, { status: 404 });
  if (!isTestEmail(user.email)) return NextResponse.json({ error: "Not a test account" }, { status: 409 });

  const now = new Date();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_HOURS * 60 * 60 * 1000);
  await db.insert(sessions).values({ token, userId: user.id, expiresAt, ipAddress: "", userAgent: "test-login", createdAt: now, updatedAt: now });

  const response = NextResponse.redirect(new URL(safePath(query.get("to"), "/home"), request.url));
  response.cookies.set(SESSION_COOKIE, signedSessionCookie(token), { httpOnly: true, sameSite: "lax", path: "/", expires: expiresAt });
  return response;
}
