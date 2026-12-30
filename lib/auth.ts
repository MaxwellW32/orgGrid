import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, rateLimit, sessions, users, verifications } from "@/db/schema";
import { APP_NAME } from "@/lib/constants";
import { log } from "@/lib/log";
import { sendMail } from "@/lib/mail";
import { magicLinkEmail } from "@/lib/mail/templates";
import { isTestEmail } from "@/lib/test-mode";

// Better Auth: database sessions in our own tables, Google plus an email sign-in link. Only people an admin
// added can sign in (the client: the admin "gives out logins"), and only while active. ADMIN_EMAILS may sign in on an
// empty database and become admins, which is how the first admin gets in.

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
export const googleEnabled = Boolean(googleClientId && googleClientSecret);

export const NOT_INVITED = `That email isn't set up in ${APP_NAME} yet. Ask an admin to add you.`;

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

async function activeUserByEmail(email: string) {
  const [row] = await db
    .select({ id: users.id, active: users.active })
    .from(users)
    .where(eq(sql`lower(${users.email})`, email.trim().toLowerCase()));
  return row ?? null;
}

const DAY = 60 * 60 * 24;
const baseURL = process.env.BETTER_AUTH_URL;
if (process.env.NODE_ENV === "production" && (!baseURL || /localhost|127\.0\.0\.1/.test(baseURL))) {
  log.error("auth.base_url_misconfigured", { baseURL: baseURL ?? null, hint: "Set BETTER_AUTH_URL to the public https origin in .env.local." });
}

export const auth = betterAuth({
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: users, session: sessions, account: accounts, verification: verifications, rateLimit },
  }),
  user: {
    additionalFields: {
      role: { type: "string", required: false, input: false },
      active: { type: "boolean", required: false, input: false },
    },
  },
  // Someone an admin added may use Google and the email link, whichever they press first. Google is only linked when it says
  // the address is verified (so it is not in trustedProviders), and our own row has to be too: createPerson sets that.
  account: { accountLinking: { enabled: true } },
  session: { expiresIn: 30 * DAY, updateAge: DAY },
  socialProviders: googleEnabled
    ? { google: { clientId: googleClientId!, clientSecret: googleClientSecret!, prompt: "select_account" } }
    : {},
  rateLimit: { enabled: true, storage: "database" },
  plugins: [
    magicLink({
      expiresIn: 60 * 60,
      async sendMagicLink({ email, url }) {
        const sent = await sendMail(magicLinkEmail({ to: email, url }));
        // Never "check your email" for one that can't come.
        if (!sent && !isTestEmail(email)) throw new APIError("SERVICE_UNAVAILABLE", { message: `Email links aren't set up here yet.${googleEnabled ? " Use Google instead." : " Ask an admin."}` });
      },
    }),
    nextCookies(),
  ],
  hooks: {
    // A link is only ever sent to someone who can use it; everyone else gets a clear answer, not a dead email.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/magic-link") return;
      const email = typeof ctx.body?.email === "string" ? ctx.body.email : "";
      const user = await activeUserByEmail(email);
      if (user?.active) return;
      if (!user && adminEmails().includes(email.trim().toLowerCase())) return;
      throw new APIError("FORBIDDEN", { message: NOT_INVITED });
    }),
  },
  databaseHooks: {
    user: {
      create: {
        // Accounts are made by an admin (actions/admin.ts) or the seed, never by signing in, except ADMIN_EMAILS.
        async before(user) {
          if (!adminEmails().includes(user.email.trim().toLowerCase())) {
            log.warn("auth.sign_up_refused", { domain: user.email.split("@")[1] ?? "" });
            return false;
          }
          const name = user.name?.trim() || user.email.split("@")[0];
          return { data: { ...user, name, role: "admin" } };
        },
      },
    },
    session: {
      create: {
        async before(session) {
          const [row] = await db.select({ active: users.active }).from(users).where(eq(users.id, session.userId));
          if (!row?.active) return false;
          return { data: session };
        },
        async after(session) {
          await db.update(users).set({ joinedAt: new Date() }).where(and(eq(users.id, session.userId), isNull(users.joinedAt)));
        },
      },
    },
  },
});

export type Auth = typeof auth;
