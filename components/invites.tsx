"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { createPeople, sendInvites } from "@/actions/people";
import { Choices, Field } from "@/components/action-form";
import { Dialog } from "@/components/dialog";
import { ERR } from "@/lib/action-result";
import { ROLE_LABEL, ROLES, type Role } from "@/lib/constants";
import { PEOPLE_LIST_MAX, readPeopleList } from "@/lib/people-list";

const AT_ONCE = 5; // what one request takes (actions/people.ts)
const count = (n: number, one = "person", many = "people") => `${n} ${n === 1 ? one : many}`;

/** Sends invites a few at a time, so a long list shows how far it is. Says at the end how many went out, and why not. */
async function invite(ids: string[], onProgress: (done: number) => void): Promise<{ sent: number; problem: string | null }> {
  let sent = 0;
  let problem: string | null = null;
  for (let i = 0; i < ids.length; i += AT_ONCE) {
    onProgress(i);
    const result = await sendInvites({ ids: ids.slice(i, i + AT_ONCE) }).catch(() => null);
    if (!result?.ok) return { sent, problem: result?.error ?? ERR.server };
    const { outcomes } = result.data;
    sent += outcomes.filter((o) => o === "sent").length;
    if (outcomes.includes("off")) return { sent, problem: "Email isn't set up on this server." };
    if (outcomes.includes("failed")) problem = "Some didn't go out. Try those again.";
    else if (outcomes.includes("test")) problem ??= "Test accounts don't send or get real emails.";
  }
  return { sent, problem };
}

function report(before: string, { sent, problem }: { sent: number; problem: string | null }) {
  const text = [before, sent > 0 || !problem ? `${count(sent, "invite", "invites")} sent.` : "No invites sent.", problem].filter(Boolean).join(" ");
  if (problem) toast.warning(text);
  else toast.success(text);
}

/** Invites one person, or everyone who still needs one. */
export function InviteButton({ ids, confirm, className = "btn btn-sm", children }: { ids: string[]; confirm?: string; className?: string; children: ReactNode }) {
  const [done, setDone] = useState<number | null>(null);
  return (
    <button
      type="button"
      className={className}
      disabled={done !== null}
      onClick={async () => {
        if (confirm && !window.confirm(confirm)) return;
        setDone(0);
        report("", await invite(ids, setDone));
        setDone(null);
      }}
    >
      {done === null ? children : ids.length > AT_ONCE ? `Sending ${done} of ${ids.length}…` : "Sending…"}
    </button>
  );
}

/** Adds many people from a pasted list. What was understood is shown under it while typing; nothing is added before the button. */
export function AddPeopleList({ known }: { /** Email addresses that are here already. */ known: string[] }) {
  return (
    <Dialog trigger="Add a list" title="Add a list of people">
      {(close) => <ListForm known={known} close={close} />}
    </Dialog>
  );
}

function ListForm({ known, close }: { known: string[]; close: () => void }) {
  const [text, setText] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const [send, setSend] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const here = new Set(known);
  const { people, problems } = readPeopleList(text, role);
  const fresh = people.filter((p) => !here.has(p.email));
  const left = [...problems, ...people.filter((p) => here.has(p.email)).map((p) => ({ text: p.email, why: "They are here already." }))];
  const tooMany = people.length > PEOPLE_LIST_MAX;

  async function add() {
    setError(null);
    setBusy("Adding…");
    const result = await createPeople({ text, role }).catch(() => null);
    if (!result?.ok) {
      setBusy(null);
      return setError(result?.error ?? ERR.server);
    }
    const { ids } = result.data;
    if (send) report(`${count(ids.length)} added.`, await invite(ids, (done) => setBusy(`Sending invites, ${done} of ${ids.length}…`)));
    else toast.success(`${count(ids.length)} added.`);
    close();
  }

  return (
    <form
      className="grid gap-4"
      aria-busy={busy !== null}
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <fieldset disabled={busy !== null} className="contents">
        <Field label="Names and emails" hint="One person per line. You can also paste rows from a spreadsheet, or only emails.">
          <textarea className="input" rows={6} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={"Jane Doe, jane@bluepeak.com, Manager\nSam Lee, sam@bluepeak.com"} />
        </Field>
        <Field label="Role, for anyone without one in the list">
          <select className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <Choices items={ROLES.map((r) => ({ id: r, name: ROLE_LABEL[r] }))} />
          </select>
        </Field>
        <div aria-live="polite" className="grid gap-4 empty:hidden">
          {fresh.length > 0 ? (
            <div>
              <h3>{count(fresh.length)} to add</h3>
              <ul className="mt-2 max-h-60 divide-y divide-line overflow-y-auto rounded-md border border-line text-sm">
                {fresh.map((p) => (
                  <li key={p.email} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="min-w-0">
                      <strong className="block break-words">{p.name}</strong>
                      <span className="break-all text-muted">{p.email}</span>
                      {p.title ? <span className="block text-muted">{p.title}</span> : null}
                    </span>
                    <span className="shrink-0">{ROLE_LABEL[p.role]}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {left.length > 0 ? (
            <div>
              <h3>{left.length} left out</h3>
              <ul className="mt-2 max-h-40 divide-y divide-line overflow-y-auto rounded-md border border-line text-sm">
                {left.map((p, i) => (
                  <li key={i} className="px-3 py-2">
                    <span className="block break-all">{p.text}</span>
                    <span className="text-muted">{p.why}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-brand" checked={send} onChange={(e) => setSend(e.target.checked)} />
          Email each of them an invite
        </label>
        {tooMany || error ? (
          <p role="alert" className="text-sm font-semibold text-danger">
            {tooMany ? `Add at most ${PEOPLE_LIST_MAX} people at a time.` : error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary" disabled={fresh.length === 0 || tooMany}>
            {busy ?? (fresh.length > 0 ? `Add ${count(fresh.length)}` : "Add people")}
          </button>
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}
