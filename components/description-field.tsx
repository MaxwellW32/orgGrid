"use client";

import { LoaderCircle, Sparkles, Undo2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useAi, useAiOn } from "@/components/ai";
import { LIMITS } from "@/lib/constants";

/** Where the task is, so AI knows what it belongs to: a new one under a deliverable, a new subtask, or one that exists. */
export type DescribeTarget = { deliverableId: string } | { parentTaskId: string } | { taskId: string };

const QUIET = "inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-strong disabled:cursor-not-allowed disabled:text-muted pointer-coarse:min-h-11";

/**
 * What has to be done, in a form that also has the task's name (`title`). AI can write it from the name, or tidy up rough
 * notes; it only fills the box, and Undo brings back what was there.
 */
export function DescriptionField({ target, defaultValue, required = false, autoFocus }: { target: DescribeTarget; defaultValue?: string | null; required?: boolean; autoFocus?: boolean }) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const ai = useAiOn();
  const { busy, error, ask } = useAi();
  const [hasText, setHasText] = useState(Boolean(defaultValue));
  const [before, setBefore] = useState<string | null>(null);
  const [needsName, setNeedsName] = useState(false);

  /** As if it was typed, so the pop-up knows there is something to keep. */
  const fill = (text: string) => {
    const el = box.current;
    if (!el) return;
    el.setRangeText(text, 0, el.value.length, "end");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const write = async () => {
    const el = box.current;
    const name = el?.form?.elements.namedItem("title");
    if (!el || !(name instanceof HTMLInputElement)) return;
    setNeedsName(!name.value.trim());
    if (!name.value.trim()) return name.focus();
    const notes = el.value;
    const answer = await ask<{ description: string }>("description", { ...target, title: name.value, notes });
    if (!answer) return;
    fill(answer.description);
    setBefore(notes);
  };

  return (
    <div className="col-span-full min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <label className="label" htmlFor={id}>
          {required ? "Description" : "Description (optional)"}
        </label>
        {ai ? (
          <span className="flex items-center gap-4">
            {before !== null && !busy ? (
              <button
                type="button"
                className={QUIET}
                onClick={() => {
                  fill(before);
                  setBefore(null);
                }}
              >
                <Undo2 aria-hidden size={15} />
                Undo
              </button>
            ) : null}
            <button type="button" className={QUIET} onClick={write} disabled={busy}>
              {busy ? <LoaderCircle aria-hidden size={15} className="animate-spin motion-reduce:animate-none" /> : <Sparkles aria-hidden size={15} />}
              {busy ? "Writing…" : hasText ? "Improve with AI" : "Write with AI"}
            </button>
          </span>
        ) : null}
      </div>
      <textarea
        ref={box}
        id={id}
        className="input field-sizing-content max-h-80 min-h-28 read-only:opacity-60"
        name="description"
        rows={4}
        maxLength={LIMITS.text}
        defaultValue={defaultValue ?? ""}
        required={required}
        autoFocus={autoFocus}
        readOnly={busy}
        aria-busy={busy}
        placeholder="What needs doing, and how we'll know it's done"
        onChange={(event) => setHasText(Boolean(event.target.value.trim()))}
      />
      {needsName || error ? (
        <p role="alert" className="mt-1 text-sm font-semibold text-danger">
          {needsName ? "Name it first, so AI knows what to write about." : error}
        </p>
      ) : null}
    </div>
  );
}
