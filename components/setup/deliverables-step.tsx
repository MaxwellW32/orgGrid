"use client";

import { Quote, Search } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { addDeliverables, saveDraft } from "@/actions/planning";
import { Field } from "@/components/action-form";
import { AiButton, AiError, AskBar, attempt, Suggested, Thinking, useAi, useDraft } from "@/components/ai";
import { Section } from "@/components/ui";
import { findQuote, type DeliverableDraft } from "@/lib/ai/plan";
import { LIMITS } from "@/lib/constants";

type Items = { items: DeliverableDraft[] };

/** Suggested deliverables to edit, add or skip, next to the contract they come from. */
export function SuggestDeliverables({ projectId, sow, initial, have }: { projectId: string; sow: string; initial: Items; have: number }) {
  const { draft, change, flush } = useDraft<Items>(initial, (d) => saveDraft({ projectId, kind: "deliverables", draft: d }));
  const { busy, error, ask } = useAi();
  const [wish, setWish] = useState("");
  const [quote, setQuote] = useState<{ text: string } | null>(null);
  const [adding, add] = useTransition();
  const { items } = draft;

  async function suggest() {
    if (busy) return;
    await flush();
    const known = new Set(items.map((i) => i.key));
    const answer = await ask<Items>("deliverables", { projectId, ask: wish });
    if (!answer) return;
    const fresh = answer.items.filter((i) => !known.has(i.key));
    if (fresh.length === 0) toast("Nothing to add: the statement of work looks covered.");
    change((now) => ({ items: [...now.items, ...fresh] }));
  }

  const without = (keys: Set<string>) => (now: Items) => ({ items: now.items.filter((i) => !keys.has(i.key)) });
  const accept = (chosen: DeliverableDraft[]) =>
    add(async () => {
      const keys = new Set(chosen.map((i) => i.key));
      const result = await attempt(addDeliverables({ projectId, items: chosen, rest: without(keys)(draft) }));
      if (!result.ok) return void toast.error(result.error);
      if (result.message) toast.success(result.message);
      change(without(keys), true);
    });
  const edit = (key: string, patch: Partial<DeliverableDraft>) => change((now) => ({ items: now.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));
  const nameless = items.some((i) => !i.title.trim());

  return (
    <div className="grid items-start gap-x-6 lg:grid-cols-[1fr_24rem]">
      <Section
        title={items.length ? `Suggestions (${items.length})` : "Suggestions"}
        actions={
          items.length > 1 ? (
            <button type="button" className="btn btn-primary btn-sm" disabled={adding || nameless} onClick={() => accept(items)}>
              {adding ? "Adding…" : `Add all ${items.length}`}
            </button>
          ) : null
        }
        className="min-w-0"
      >
        <AskBar value={wish} onChange={setWish} onAsk={suggest} placeholder="Anything to focus on? For example: only the first phase">
          <AiButton busy={busy} onClick={suggest} className={`btn ${items.length ? "" : "btn-primary"}`}>
            {busy ? "Working…" : items.length || have ? "Suggest more" : "Suggest deliverables"}
          </AiButton>
        </AskBar>
        <AiError>{error}</AiError>
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.key} className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <Suggested />
                <span className="flex gap-2">
                  <button type="button" className="btn btn-sm" disabled={adding} onClick={() => change(without(new Set([item.key])))}>
                    Skip<span className="sr-only"> {item.title}</span>
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" disabled={adding || !item.title.trim()} onClick={() => accept([item])}>
                    Add<span className="sr-only"> {item.title}</span>
                  </button>
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
                <Field label="Deliverable">
                  <input className="input font-semibold" value={item.title} maxLength={LIMITS.title} onChange={(e) => edit(item.key, { title: e.target.value })} />
                </Field>
                <Field label="Due">
                  <input className="input" type="date" value={item.dueDate} onChange={(e) => edit(item.key, { dueDate: e.target.value })} />
                </Field>
                <Field label="Description" wide>
                  <textarea className="input field-sizing-content" rows={2} value={item.description} maxLength={LIMITS.text} onChange={(e) => edit(item.key, { description: e.target.value })} />
                </Field>
              </div>
              {item.source ? <Source text={item.source} found={findQuote(sow, item.source) !== null} onShow={() => setQuote({ text: item.source })} /> : null}
            </li>
          ))}
        </ul>
        {busy ? <Thinking steps={["Reading the statement of work", "Finding what the client is paying for", "Setting the dates", "Checking nothing is missed"]} /> : null}
        {!busy && items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">{have ? "Nothing waiting. Ask for more, or go on to the team." : "AI reads the statement of work and suggests what to deliver. You edit, add or skip each one."}</p>
        ) : null}
      </Section>
      <SowPanel sow={sow} quote={quote} />
    </div>
  );
}

function Source({ text, found, onShow }: { text: string; found: boolean; onShow: () => void }) {
  return (
    <div className="mt-3 flex items-start gap-2 text-sm text-muted">
      <Quote aria-hidden size={16} className="mt-0.5 shrink-0" />
      <span className="min-w-0">
        {text}{" "}
        {found ? (
          <button type="button" className="link inline-flex items-center gap-1" onClick={onShow}>
            <Search aria-hidden size={14} />
            Show in the contract
          </button>
        ) : null}
      </span>
    </div>
  );
}

/** The contract, beside the work; the part a suggestion comes from lights up. */
function SowPanel({ sow, quote }: { sow: string; quote: { text: string } | null }) {
  const box = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLElement>(null);
  const at = quote ? findQuote(sow, quote.text) : null;
  useEffect(() => {
    if (!box.current || !mark.current) return;
    box.current.scrollTo({ top: mark.current.offsetTop - 80 });
    mark.current.scrollIntoView({ block: "nearest" });
  }, [quote]);
  return (
    <aside className="lg:sticky lg:top-6">
      <Section title="Statement of work">
        <div ref={box} tabIndex={0} aria-label="Text of the statement of work" className="relative max-h-[28rem] overflow-y-auto p-4 text-sm whitespace-pre-wrap lg:max-h-[calc(100vh-10rem)]">
          {at ? (
            <>
              {sow.slice(0, at.start)}
              <mark ref={mark} className="scroll-my-24 rounded bg-warn-soft px-0.5 font-semibold text-ink">
                {sow.slice(at.start, at.end)}
              </mark>
              {sow.slice(at.end)}
            </>
          ) : (
            sow
          )}
        </div>
      </Section>
    </aside>
  );
}
