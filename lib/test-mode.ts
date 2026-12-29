import type { Role } from "@/lib/constants";

/**
 * TEST MODE: sign in as one of the seeded personas without Google or an email link, so every screen can be checked
 * in a real browser. It only works when ALL of these hold:
 *   1. this is not a production build (`next start` / pm2 always run as production)
 *   2. TEST_MODE_SECRET is set in .env.local (16+ characters) and the request carries the same value
 *   3. the account is one of the seeded personas below (an @planhr.test address)
 *
 * set up:   npm run db:seed
 * sign in:  /api/test-login?as=<persona>&secret=<TEST_MODE_SECRET>&to=/home
 *
 * No email is ever sent to a .test address (lib/mail).
 */

export const TEST_EMAIL_DOMAIN = "@planhr.test";
/** From before the app was called PlanHR: a database seeded then still has these, and they keep working. */
const OLD_TEST_EMAIL_DOMAIN = "@orggrid.test";

type Persona = { email: string; name: string; role: Role; about: string };

export const TEST_PERSONAS = {
  admin: { email: `lorna${TEST_EMAIL_DOMAIN}`, name: "Lorna Reid", role: "admin", about: "Admin: people, roles, skills, audit log" },
  hr: { email: `hannah${TEST_EMAIL_DOMAIN}`, name: "Hannah Clarke", role: "hr", about: "HR: organizations, projects, approves requests" },
  manager: { email: `tommy${TEST_EMAIL_DOMAIN}`, name: "Tommy Grant", role: "manager", about: "Manager of the Telmid project (new, no staff yet)" },
  manager2: { email: `grace${TEST_EMAIL_DOMAIN}`, name: "Grace Bennett", role: "manager", about: "Manager of two running projects (at her limit)" },
  staff: { email: `john${TEST_EMAIL_DOMAIN}`, name: "John Brown", role: "staff", about: "Engineer, Python + Flask, free (on the bench)" },
  booked: { email: `kemar${TEST_EMAIL_DOMAIN}`, name: "Kemar Lewis", role: "staff", about: "Engineer, Python + Flask, booked on Grace's project" },
} as const satisfies Record<string, Persona>;

export type TestPersona = keyof typeof TEST_PERSONAS;
export const TEST_PERSONA_NAMES = Object.keys(TEST_PERSONAS) as TestPersona[];

export function isTestEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && [TEST_EMAIL_DOMAIN, OLD_TEST_EMAIL_DOMAIN].some((domain) => email.toLowerCase().endsWith(domain));
}

/** The addresses a persona may have in the database: today's, then the old one. */
export function personaEmails(persona: TestPersona): string[] {
  const { email } = TEST_PERSONAS[persona];
  return [email, email.replace(TEST_EMAIL_DOMAIN, OLD_TEST_EMAIL_DOMAIN)];
}

export function isTestPersona(value: string): value is TestPersona {
  return Object.hasOwn(TEST_PERSONAS, value);
}

export function testModeEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && (process.env.TEST_MODE_SECRET ?? "").length >= 16;
}

/** The production release runs from /var/www/orggrid-releases/production (deploy.sh sets these, not .env.local). */
function isProductionRelease(env: Record<string, string | undefined>): boolean {
  return [env.ORGGRID_RELEASE_DIR, env.ORGGRID_RELEASE_ROOT].some((dir) => /[\\/]production([\\/]|$)/.test(dir ?? ""));
}

/**
 * DEMO SIGN-IN: the login page lists the test accounts, one click each, so anyone on the team can try a flow as any
 * role. No secret is typed: whoever can open the page can use it. On when:
 *   - a dev server with TEST_MODE_SECRET set (the same switch as test mode), or
 *   - a built server (staging) with DEMO_LOGIN=on in its .env.local,
 * and never in the production release, whatever its .env.local says. Only the @planhr.test personas can be signed in.
 */
export function demoLoginEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (isProductionRelease(env)) return false;
  if (env.NODE_ENV !== "production") return (env.TEST_MODE_SECRET ?? "").length >= 16;
  return env.DEMO_LOGIN === "on";
}

/** The test accounts as the demo sign-in lists them. */
export const DEMO_ACCOUNTS = Object.entries(TEST_PERSONAS).map(([key, p]) => ({ key: key as TestPersona, email: p.email, name: p.name, role: p.role }));
