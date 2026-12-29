import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { DemoSignInCard } from "@/components/demo-sign-in";
import { LoginForm } from "@/components/login-form";
import { APP_NAME, COMPANY_NAME } from "@/lib/constants";
import { googleEnabled } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { demoLoginEnabled } from "@/lib/test-mode";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  signup_disabled: "That account isn't set up in PlanHR yet. Ask an admin to add you.",
  unable_to_create_user: "That account isn't set up in PlanHR yet. Ask an admin to add you.",
  account_not_linked: "Sign in with the email link instead, then try Google again.",
  INVALID_TOKEN: "That sign-in link has expired or was already used. Ask for a new one.",
  EXPIRED_TOKEN: "That sign-in link has expired. Ask for a new one.",
  demo_not_seeded: "The test accounts aren't in this database yet. Load the demo data first.",
  demo_inactive: "That test account is switched off. An admin can switch it back on.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const callbackUrl = safePath(params.callbackUrl, "/home");
  if (await getViewer()) redirect(callbackUrl);
  const error = params.error ? (ERRORS[params.error] ?? "Sign-in didn't work. Try again, or ask an admin to check your account.") : null;

  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
        <div className="mb-6">
          <Image src="/bluepeak-logo.svg" alt={COMPANY_NAME} width={161} height={32} unoptimized priority className="mb-8" />
          <h1 className="h1">Sign in to {APP_NAME}</h1>
          <p className="mt-1 text-muted">Who&apos;s on what, week by week. Your admin gives out logins.</p>
        </div>
        <div className="card p-5">
          {error ? (
            <p role="alert" className="mb-4 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <LoginForm google={googleEnabled} callbackUrl={callbackUrl} />
        </div>
        {demoLoginEnabled() ? <DemoSignInCard to={callbackUrl} /> : null}
      </div>
    </main>
  );
}
