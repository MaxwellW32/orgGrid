"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { addSubtasks } from "@/actions/planning";
import { AiButton, AiError, attempt, Thinking, useAi } from "@/components/ai";
import type { SubtaskDraft } from "@/lib/ai/plan";
import { LIMITS } from "@/lib/constants";

/** On a task's page: AI splits it into steps, for whoever is doing it to tick, change and add. */
export function SuggestSubtasks({ taskId }: { taskId: string }) {
  const { busy, error, ask } = useAi();
  const [items, setItems] = useState<(SubtaskDraft & { on: boolean })[]>([]);
  const [adding, add] = useTransition();
  const chosen = items.filter((i) => i.on && i.title.trim());
  const edit = (key: string, patch: Partial<(typeof items)[number]>) => setItems((now) => now.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  async function suggest() {
    const answer = await ask<{ items: SubtaskDraft[] }>("subtasks", { taskId });
    if (!answer) return;
    if (answer.items.length === 0) toast("Nothing to add: the subtasks look complete.");
    setItems(answer.items.map((i) => ({ ...i, on: true })));
  }

  const accept = () =>
    add(async () => {
      const result = await attempt(addSubtasks({ taskId, items: chosen.map(({ key, title, description, dueDate }) => ({ key, title, description, dueDate })) }));
      if (!result.ok) return void toast.error(result.error);
      if (result.message) toast.success(result.message);
      setItems([]);
    });

  if (busy) return <Thinking rows={2} steps={["Reading the task", "Splitting it into steps", "Setting the dates"]} />;
  return (
    <div className="border-t border-line bg-brand-soft first:border-t-0">
      <AiError>{error}</AiError>
      {items.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3 p-4">
          <AiButton busy={false} onClick={suggest} className="btn">
            Break it down with AI
          </AiButton>
          <span className="text-sm text-muted">It suggests the steps. You choose which to add.</span>
        </div>
      ) : (
        <div className="p-4">
          <ul className="grid gap-2">
            {items.map((item) => (
              <li key={item.key} className="card flex flex-wrap items-center gap-3 px-3 py-2">
                <input type="checkbox" className="size-5 shrink-0 accent-brand" checked={item.on} aria-label={`Add ${item.title}`} onChange={(e) => edit(item.key, { on: e.target.checked })} />
                <input className="input min-w-0 flex-1 basis-56" aria-label="Subtask" value={item.title} maxLength={LIMITS.title} onChange={(e) => edit(item.key, { title: e.target.value })} />
                <input className="input w-40" type="date" aria-label={`Due date of ${item.title}`} value={item.dueDate} onChange={(e) => edit(item.key, { dueDate: e.target.value })} />
                <textarea className="input field-sizing-content basis-full text-sm" rows={1} aria-label={`Description of ${item.title}`} placeholder="Description" value={item.description} maxLength={LIMITS.text} onChange={(e) => edit(item.key, { description: e.target.value })} />
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={adding || chosen.length === 0} onClick={accept}>
              {adding ? "Adding…" : chosen.length === 1 ? "Add 1 subtask" : `Add ${chosen.length} subtasks`}
            </button>
            <button type="button" className="btn" disabled={adding} onClick={() => setItems([])}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
