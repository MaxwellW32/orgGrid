"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-result";

// What every AI suggestion on screen shares: asking for it, waiting for it, and keeping what is left for next time.

/** A save that never reached the server (no connection, a restart) is a message, not a lost page. */
export async function attempt<T>(save: Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await save;
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: "That wasn't saved. Check your connection and try again." };
  }
}

const On = createContext(false);

/** Whether AI is on here, for forms used all over the app. Set once, by the app's layout. */
export function AiProvider({ on, children }: { on: boolean; children: ReactNode }) {
  return <On value={on}>{children}</On>;
}
export const useAiOn = () => useContext(On);

type Reply<T> = { ok: true; data: T } | { ok: false; error: string };

export function useAi() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Null when it failed; the reason is in `error`. */
  const ask = useCallback(async <T,>(job: string, input: object): Promise<T | null> => {
    setBusy(true);
    setError(null);
    let reply: Reply<T>;
    try {
      const response = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...input, job }) });
      reply = await response.json();
    } catch {
      reply = { ok: false, error: "No answer came back. Check your connection and try again." };
    }
    setBusy(false);
    if (reply.ok) return reply.data;
    setError(reply.error);
    return null;
  }, []);
  return { busy, error, ask };
}

/** A set of suggestions being edited: every change is saved a moment later, so leaving and coming back loses nothing. */
export function useDraft<D>(initial: D, save: (draft: D) => Promise<ActionResult>) {
  const [draft, setDraft] = useState(initial);
  const latest = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  const flush = useCallback(async () => {
    if (timer.current === null) return;
    clearTimeout(timer.current);
    timer.current = null;
    const result = await attempt(saveRef.current(latest.current));
    if (!result.ok) toast.error(result.error);
  }, []);
  /** `saved`: the server already has it, so there is nothing to send. */
  const change = useCallback(
    (update: (now: D) => D, saved = false) => {
      latest.current = update(latest.current);
      setDraft(latest.current);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = saved ? null : setTimeout(flush, 600);
    },
    [flush],
  );
  useEffect(() => () => void flush(), [flush]);
  return { draft, change, flush };
}

export function AiButton({ busy, onClick, className = "btn btn-primary", disabled = false, label, children }: { busy: boolean; onClick: () => void; className?: string; disabled?: boolean; label?: string; children: ReactNode }) {
  return (
    <button type="button" className={className} onClick={onClick} disabled={busy || disabled} aria-label={label}>
      {busy ? <LoaderCircle aria-hidden size={18} className="animate-spin motion-reduce:animate-none" /> : <Sparkles aria-hidden size={18} />}
      {children}
    </button>
  );
}

/** While it works: what it is doing, and the shape of what is coming. */
export function Thinking({ steps, rows = 3 }: { steps: string[]; rows?: number }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, steps.length - 1)), 4500);
    return () => clearInterval(timer);
  }, [steps.length]);
  return (
    <div className="p-4">
      <p role="status" className="flex items-center gap-2 font-semibold text-brand-strong">
        <LoaderCircle aria-hidden size={18} className="animate-spin motion-reduce:animate-none" />
        {steps[step]}…
      </p>
      <p className="mt-1 text-sm text-muted">This usually takes 10 to 30 seconds. You can keep working meanwhile.</p>
      <div aria-hidden className="mt-4 grid gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="animate-pulse rounded-lg border border-line p-4 motion-reduce:animate-none" style={{ animationDelay: `${i * 200}ms` }}>
            <div className="h-4 w-1/2 rounded bg-glacier" />
            <div className="mt-3 h-3 w-full rounded bg-brand-soft" />
            <div className="mt-2 h-3 w-2/3 rounded bg-brand-soft" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AiError({ children }: { children: string | null }) {
  return children ? (
    <p role="alert" className="mx-4 my-3 rounded-md bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
      {children}
    </p>
  ) : null;
}

/** "Suggested" on anything AI wrote that nobody has added yet. */
export function Suggested() {
  return (
    <span className="badge badge-brand">
      <Sparkles aria-hidden size={13} />
      Suggested
    </span>
  );
}

/** What to steer the next suggestions by, next to the button that asks for them. */
export function AskBar({ value, onChange, placeholder, onAsk, children }: { value: string; onChange: (value: string) => void; placeholder: string; onAsk: () => void; children: ReactNode }) {
  return (
    <form
      className="flex flex-wrap items-center gap-2 border-b border-line bg-brand-soft p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onAsk();
      }}
    >
      <input className="input min-w-0 flex-1 basis-64" value={value} onChange={(e) => onChange(e.target.value)} maxLength={500} aria-label="Anything to focus on?" placeholder={placeholder} />
      {children}
    </form>
  );
}
