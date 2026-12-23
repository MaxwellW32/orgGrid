import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { safePath } from "@/lib/safe-path";
import { isTestPersona, TEST_PERSONA_NAMES, testModeEnabled } from "@/lib/test-mode";
import { createTestSession } from "@/lib/test-session";

const SESSION_HOURS = 12;

const notFound = () => new NextResponse("Not found", { status: 404 });

function secretMatches(given: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(process.env.TEST_MODE_SECRET ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

const REFUSED = {
  not_seeded: { error: "Test accounts are not seeded. Run: npm run db:seed", status: 404 },
  not_test_account: { error: "Not a test account", status: 409 },
  inactive: { error: "That test account is switched off", status: 409 },
} as const;

/**
 * Development-only sign-in for the seeded personas, for scripts (rules in lib/test-mode.ts):
 *   GET /api/test-login?as=<persona>&secret=<TEST_MODE_SECRET>[&to=/path]
 * People use the demo sign-in on the login page instead (actions/demo-login.ts).
 */
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  if (!testModeEnabled() || !secretMatches(query.get("secret") ?? "")) return notFound();

  const as = query.get("as") ?? "";
  if (!isTestPersona(as)) return NextResponse.json({ error: `as must be one of: ${TEST_PERSONA_NAMES.join(", ")}` }, { status: 400 });

  const session = await createTestSession(as, { hours: SESSION_HOURS, userAgent: "test-login" });
  if (!session.ok) return NextResponse.json({ error: REFUSED[session.reason].error }, { status: REFUSED[session.reason].status });

  const response = NextResponse.redirect(new URL(safePath(query.get("to"), "/home"), request.url));
  response.cookies.set(session.name, session.value, session.options);
  return response;
}
