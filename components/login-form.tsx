"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LoginForm({ google, callbackUrl }: { google: boolean; callbackUrl: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" | "sent" } | { kind: "error"; message: string }>({ kind: "idle" });

  async function sendLink(event: React.FormEvent) {
    event.preventDefault();
    setState({ kind: "sending" });
    const { error } = await authClient.signIn.magicLink({ email, callbackURL: callbackUrl, errorCallbackURL: "/login" });
    if (error) setState({ kind: "error", message: error.message ?? "That didn't work. Try again." });
    else setState({ kind: "sent" });
  }

  if (state.kind === "sent") {
    return (
      <div>
        <h2 className="h2">Check your email</h2>
        <p className="mt-1 text-sm text-muted">
          We sent a sign-in link to <strong className="text-ink">{email}</strong>. It works once and expires in an hour.
        </p>
        <button type="button" className="btn mt-4" onClick={() => setState({ kind: "idle" })}>
          Use another email
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {google ? (
        <>
          <button
            type="button"
            className="btn w-full py-2"
            onClick={() => authClient.signIn.social({ provider: "google", callbackURL: callbackUrl, errorCallbackURL: "/login" })}
          >
            Continue with Google
          </button>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>
        </>
      ) : null}
      <form onSubmit={sendLink} className="space-y-3">
        <label className="block">
          <span className="label">Work email</span>
          <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@bluepeak.com" />
        </label>
        {state.kind === "error" ? (
          <p role="alert" className="text-sm font-semibold text-danger">
            {state.message}
          </p>
        ) : null}
        <button type="submit" className="btn btn-primary w-full py-2" disabled={state.kind === "sending"}>
          {state.kind === "sending" ? "Sending…" : "Email me a sign-in link"}
        </button>
      </form>
    </div>
  );
}
