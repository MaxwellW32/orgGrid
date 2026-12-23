import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { googleEnabled } from "@/lib/auth";
import { APP_NAME, COMPANY_NAME } from "@/lib/constants";
import { safePath } from "@/lib/safe-path";
import { TEST_PERSONAS, testModeEnabled } from "@/lib/test-mode";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  signup_disabled: "That account isn't set up in orgGrid yet. Ask an admin to add you.",
  unable_to_create_user: "That account isn't set up in orgGrid yet. Ask an admin to add you.",
  account_not_linked: "Sign in with the email link instead, then try Google again.",
  INVALID_TOKEN: "That sign-in link has expired or was already used. Ask for a new one.",
  EXPIRED_TOKEN: "That sign-in link has expired. Ask for a new one.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const callbackUrl = safePath(params.callbackUrl, "/home");
  if (await getViewer()) redirect(callbackUrl);
  const error = params.error ? (ERRORS[params.error] ?? "Sign-in didn't work. Try again, or ask an admin to check your account.") : null;
  const personas = testModeEnabled() ? Object.entries(TEST_PERSONAS).map(([key, p]) => ({ key, name: p.name, about: p.about })) : [];

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-6">
        <div className="text-sm font-bold tracking-wide text-brand uppercase">{COMPANY_NAME}</div>
        <h1 className="h1">Sign in to {APP_NAME}</h1>
        <p className="mt-1 text-sm text-muted">Who&apos;s on what, week by week. Your admin gives out logins.</p>
      </div>
      <div className="card card-pad">
        {error ? (
          <p role="alert" className="mb-4 rounded-md bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        ) : null}
        <LoginForm google={googleEnabled} callbackUrl={callbackUrl} />
      </div>
      {personas.length ? (
        <div className="mt-6 card card-pad">
          <h2 className="h2">Development: sign in as a test persona</h2>
          <p className="mb-2 text-xs text-muted">Only on a dev server with TEST_MODE_SECRET set. Use scripts/test-browser.mjs or the test-login link.</p>
          <ul className="space-y-1 text-sm">
            {personas.map((p) => (
              <li key={p.key}>
                <code className="text-xs">{p.key}</code> · {p.name} — <span className="text-muted">{p.about}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </main>
  );
}
