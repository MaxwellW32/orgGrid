"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveDraft } from "@/actions/planning";
import { bookDirectly, requestStaff } from "@/actions/staffing";
import { AiButton, AiError, AskBar, attempt, Suggested, Thinking, useAi, useDraft } from "@/components/ai";
import { Section } from "@/components/ui";
import type { TeamDraft } from "@/lib/ai/plan";

export type TeamPerson = { id: string; name: string; title: string | null; skills: string[]; free: boolean };

/** Who AI would put on the project and why. HR books them; a manager asks HR. */
export function SuggestTeam({ projectId, people, initial, mode, from }: { projectId: string; people: TeamPerson[]; initial: TeamDraft; mode: "book" | "request"; from: string }) {
  const { draft, change, flush } = useDraft<TeamDraft>(initial, (d) => saveDraft({ projectId, kind: "team", draft: d }));
  const { busy, error, ask } = useAi();
  const [wish, setWish] = useState("");
  const [placing, place] = useTransition();
  const byId = new Map(people.map((p) => [p.id, p]));
  const items = draft.items.flatMap((item) => {
    const person = byId.get(item.userId);
    return person ? [{ ...item, person }] : [];
  });
  const open = items.filter((i) => i.person.free);
  const book = mode === "book";

  async function suggest() {
    if (busy) return;
    await flush();
    const answer = await ask<TeamDraft>("team", { projectId, ask: wish });
    if (answer) change(() => answer);
  }

  const take = (chosen: typeof items) =>
    place(async () => {
      let placed = 0;
      // One at a time: each is checked against the person's other bookings.
      for (const item of chosen) {
        const form = new FormData();
        form.set("projectId", projectId);
        form.set("userId", item.userId);
        form.set("startDate", from);
        form.set("endDate", "");
        if (!book) form.set("note", item.reason);
        const result = await attempt(book ? bookDirectly(form) : requestStaff(form));
        if (!result.ok) {
          toast.error(result.error);
          continue;
        }
        placed++;
        change((now) => ({ ...now, items: now.items.filter((i) => i.key !== item.key) }));
      }
      if (placed) toast.success(book ? `${placed === 1 ? "1 person" : `${placed} people`} booked.` : `${placed === 1 ? "Request" : `${placed} requests`} sent to HR.`);
    });

  return (
    <Section
      title={items.length ? `Suggestions (${items.length})` : "Suggestions"}
      actions={
        open.length > 1 ? (
          <button type="button" className="btn btn-primary btn-sm" disabled={placing} onClick={() => take(open)}>
            {placing ? "Working…" : book ? `Book all ${open.length}` : `Ask HR for all ${open.length}`}
          </button>
        ) : null
      }
      className="min-w-0"
    >
      <AskBar value={wish} onChange={setWish} onAsk={suggest} placeholder="Anything to focus on? For example: keep it to three people">
        <AiButton busy={busy} onClick={suggest} className={`btn ${items.length ? "" : "btn-primary"}`}>
          {busy ? "Working…" : items.length ? "Suggest again" : "Suggest a team"}
        </AiButton>
      </AskBar>
      <AiError>{error}</AiError>
      {busy ? (
        <Thinking steps={["Reading the deliverables", "Looking at who is free for these dates", "Matching skills to the work", "Choosing the smallest team that covers it"]} />
      ) : (
        <>
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={item.key} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4">
                <div className="min-w-0 flex-1 basis-72">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link className="link" href={`/people/${item.userId}`}>
                      {item.person.name}
                    </Link>
                    <span className="text-sm text-muted">{item.person.title}</span>
                    {item.person.free ? <Suggested /> : <span className="badge badge-warn">No longer free</span>}
                  </div>
                  <p className="mt-1">{item.reason}</p>
                  {item.person.skills.length ? <p className="mt-1 text-sm text-muted">Skills: {item.person.skills.join(", ")}</p> : null}
                  {item.covers.length ? <p className="text-sm text-muted">Would work on: {item.covers.join(", ")}</p> : null}
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-sm" disabled={placing} onClick={() => change((now) => ({ ...now, items: now.items.filter((i) => i.key !== item.key) }))}>
                    Skip<span className="sr-only"> {item.person.name}</span>
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" disabled={placing || !item.person.free} onClick={() => take([item])}>
                    {book ? "Book" : "Ask HR"}
                    <span className="sr-only"> for {item.person.name}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {items.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted">AI matches the deliverables to the skills of people who are free for these dates.</p> : null}
          {draft.gaps.length ? (
            <div className="rounded-b-lg border-t border-line bg-warn-soft p-4 text-sm text-warn">
              <strong>Nobody free covers this:</strong>
              <ul className="mt-1 list-disc pl-5">
                {draft.gaps.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </Section>
  );
}
