import type { Role } from "@/lib/constants";

/**
 * TEST MODE: sign in as one of the seeded personas without Google or an email link, so every screen can be checked
 * in a real browser. It only works when ALL of these hold:
 *   1. this is not a production build (`next start` / pm2 always run as production)
 *   2. TEST_MODE_SECRET is set in .env.local (16+ characters) and the request carries the same value
 *   3. the account is one of the seeded personas below (an @orggrid.test address)
 *
 * set up:   npm run db:seed
 * sign in:  /api/test-login?as=<persona>&secret=<TEST_MODE_SECRET>&to=/home
 *
 * No email is ever sent to a .test address (lib/mail).
 */

export const TEST_EMAIL_DOMAIN = "@orggrid.test";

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
  return typeof email === "string" && email.toLowerCase().endsWith(TEST_EMAIL_DOMAIN);
}

export function isTestPersona(value: string): value is TestPersona {
  return Object.hasOwn(TEST_PERSONAS, value);
}

export function testModeEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && (process.env.TEST_MODE_SECRET ?? "").length >= 16;
}
