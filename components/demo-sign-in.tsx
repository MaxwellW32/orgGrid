import { signInAsTestAccount } from "@/actions/demo-login";
import { ROLE_LABEL, ROLES } from "@/lib/constants";
import { DEMO_ACCOUNTS } from "@/lib/test-mode";

// The demo sign-in on the login page (lib/test-mode.ts). Render it only when demoLoginEnabled().

function AccountOptions() {
  // Grouped by role, most powerful first.
  return [...ROLES].reverse().map((role) => {
    const people = DEMO_ACCOUNTS.filter((a) => a.role === role);
    return people.length ? (
      <optgroup key={role} label={ROLE_LABEL[role]}>
        {people.map((a) => (
          <option key={a.key} value={a.key}>
            {a.name} · {ROLE_LABEL[a.role]}
          </option>
        ))}
      </optgroup>
    ) : null;
  });
}

export function DemoSignInCard({ to }: { to: string }) {
  return (
    <div className="mt-6 card card-pad">
      <h2 className="h2">Try it as a test account</h2>
      <p className="mb-3 text-sm text-muted">Made-up people on practice data, one per role. Pick one and you&apos;re in. To be two people at once, use a second browser profile.</p>
      <form action={signInAsTestAccount} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="to" value={to} />
        <label className="min-w-56 grow">
          <span className="label">Test account</span>
          <select className="input" name="persona" defaultValue="hr">
            <AccountOptions />
          </select>
        </label>
        <button className="btn btn-primary">Sign in as</button>
      </form>
    </div>
  );
}
