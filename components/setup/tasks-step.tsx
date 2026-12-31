"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { addTasks, saveDraft } from "@/actions/planning";
import { Choices, Field } from "@/components/action-form";
import { AiButton, AiError, AskBar, attempt, Suggested, Thinking, useAi, useDraft } from "@/components/ai";
import { NewTaskForm } from "@/components/task-forms";
import { Section } from "@/components/ui";
import type { TaskDraft, TasksDraft } from "@/lib/ai/plan";
import { LIMITS } from "@/lib/constants";
import { formatDay } from "@/lib/dates";

type Option = { id: string; name: string };
export type PlannedDeliverable = { id: string; title: string; dueDate: string | null; ownerId: string | null; ownerName: string | null; tasks: { id: string; title: string; description: string | null; assigneeName: string | null; dueDate: string | null }[]; draft: TasksDraft | null };

const NONE: TasksDraft = { ownerId: "", ownerReason: "", items: [] };
/** How many deliverables are worked out at the same time when all are asked for. */
const AT_ONCE = 3;

/** Every open deliverable with its tasks, and what AI would add: who does what, by when. */
export function PlanTasks({ projectId, deliverables, people, ai }: { projectId: string; deliverables: PlannedDeliverable[]; people: Option[]; ai: boolean }) {
  const [wish, setWish] = useState("");
  const [running, setRunning] = useState(false);
  const askers = useRef(new Map<string, () => Promise<void>>());
  const register = useCallback((id: string, suggest: () => Promise<void>) => {
    askers.current.set(id, suggest);
    return () => void askers.current.delete(id);
  }, []);
  const bare = deliverables.filter((d) => d.tasks.length === 0);

  async function suggestAll() {
    if (running) return;
    setRunning(true);
    const queue = bare.map((d) => d.id);
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        for (let id = queue.shift(); id; id = queue.shift()) await askers.current.get(id)?.();
      }),
    );
    setRunning(false);
  }

  return (
    <>
      {ai ? (
        <div className="card mb-6 overflow-hidden">
          <AskBar value={wish} onChange={setWish} onAsk={bare.length ? suggestAll : () => undefined} placeholder="Anything to focus on? For example: leave time for testing">
            {bare.length ? (
              <AiButton busy={running} onClick={suggestAll}>
                {running ? "Working…" : bare.length === 1 ? "Suggest tasks" : `Suggest tasks for all ${bare.length}`}
              </AiButton>
            ) : null}
          </AskBar>
          <p className="px-4 py-3 text-sm text-muted">{people.length > 1 ? "AI suggests the tasks, who should do each and by when. Do one deliverable at a time, or all of them." : "Nobody is on the team yet, so tasks will come without a person. You can choose one later."}</p>
        </div>
      ) : null}
      {deliverables.map((d) => (
        <DeliverableTasks key={d.id} projectId={projectId} deliverable={d} people={people} ai={ai} wish={wish} register={register} />
      ))}
    </>
  );
}

function DeliverableTasks({ projectId, deliverable: d, people, ai, wish, register }: { projectId: string; deliverable: PlannedDeliverable; people: Option[]; ai: boolean; wish: string; register: (id: string, suggest: () => Promise<void>) => () => void }) {
  const { draft, change, flush } = useDraft<TasksDraft>(d.draft ?? NONE, (next) => saveDraft({ projectId, kind: "tasks", targetId: d.id, draft: next }));
  const { busy, error, ask } = useAi();
  const [adding, add] = useTransition();
  const { items } = draft;
  const known = (id: string) => (people.some((p) => p.id === id) ? id : "");
  const owner = d.ownerId ?? known(draft.ownerId);

  const suggest = async () => {
    if (busy) return;
    await flush();
    const answer = await ask<TasksDraft>("tasks", { projectId, deliverableId: d.id, ask: wish });
    if (answer) change(() => answer);
  };
  const latest = useRef(suggest);
  useEffect(() => {
    latest.current = suggest;
  });
  useEffect(() => register(d.id, () => latest.current()), [register, d.id]);

  const without = (keys: Set<string>) => (now: TasksDraft) => ({ ...now, items: now.items.filter((i) => !keys.has(i.key)) });
  const accept = (chosen: TaskDraft[]) =>
    add(async () => {
      const keys = new Set(chosen.map((i) => i.key));
      const result = await attempt(addTasks({ deliverableId: d.id, ownerId: owner, items: chosen.map((i) => ({ ...i, assigneeId: known(i.assigneeId) })), rest: without(keys)(draft) }));
      if (!result.ok) return void toast.error(result.error);
      if (result.message) toast.success(result.message);
      change(without(keys), true);
    });
  const edit = (key: string, patch: Partial<TaskDraft>) => change((now) => ({ ...now, items: now.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));

  return (
    <Section
      title={d.title}
      actions={
        <>
          <NewTaskForm deliverableId={d.id} deliverable={d.title} people={people} />
          {ai ? (
            <AiButton busy={busy} onClick={suggest} className="btn btn-sm" label={`Suggest tasks for ${d.title}`}>
              {busy ? "Working…" : items.length ? "Suggest again" : d.tasks.length ? "Suggest more" : "Suggest tasks"}
            </AiButton>
          ) : null}
        </>
      }
    >
      <p className="px-4 py-3 text-sm text-muted">
        Owner: {d.ownerName ?? "nobody yet"} · {d.dueDate ? `Due ${formatDay(d.dueDate)}` : "No due date"}
        {d.tasks.length === 0 ? " · No tasks yet" : ""}
      </p>
      {d.tasks.length ? (
        <ul className="divide-y divide-line border-t border-line text-sm">
          {d.tasks.map((t) => (
            <li key={t.id} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2.5">
              <Link className="link" href={`/tasks/${t.id}`}>
                {t.title}
              </Link>
              <span className="text-muted">
                {t.assigneeName ?? "Nobody yet"} · {t.dueDate ? formatDay(t.dueDate) : "No due date"}
              </span>
              {t.description ? <p className="line-clamp-2 basis-full text-muted">{t.description}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <AiError>{error}</AiError>
      {busy ? (
        <Thinking rows={2} steps={["Reading the deliverable", "Breaking it into tasks", "Matching each task to someone's skills", "Setting the dates"]} />
      ) : items.length ? (
        <div className="border-t border-line bg-page p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <Suggested />
            <button type="button" className="btn btn-primary btn-sm" disabled={adding || items.some((i) => !i.title.trim())} onClick={() => accept(items)}>
              {adding ? "Adding…" : items.length === 1 ? "Add it" : `Add all ${items.length}`}
            </button>
          </div>
          {d.ownerId ? null : (
            <div className="card card-pad mb-3">
              <Field label="Owner" hint={owner && draft.ownerReason ? `${draft.ownerReason} Saved when you add a task.` : "Who answers for the whole deliverable. Saved when you add a task."}>
                <select className="input sm:max-w-sm" value={owner} onChange={(e) => change((now) => ({ ...now, ownerId: e.target.value, ownerReason: "" }))}>
                  <option value="">No owner yet</option>
                  <Choices items={people} />
                </select>
              </Field>
            </div>
          )}
          <ul className="grid gap-3">
            {items.map((item) => (
              <li key={item.key} className="card card-pad">
                <div className="grid gap-3 sm:grid-cols-[1fr_14rem_11rem]">
                  <Field label="Task">
                    <input className="input font-semibold" value={item.title} maxLength={LIMITS.title} onChange={(e) => edit(item.key, { title: e.target.value })} />
                  </Field>
                  <Field label="Who">
                    <select className="input" value={known(item.assigneeId)} onChange={(e) => edit(item.key, { assigneeId: e.target.value, reason: "" })}>
                      <option value="">Nobody yet</option>
                      <Choices items={people} />
                    </select>
                  </Field>
                  <Field label="Due">
                    <input className="input" type="date" value={item.dueDate} onChange={(e) => edit(item.key, { dueDate: e.target.value })} />
                  </Field>
                  <Field label="Description" wide>
                    <textarea className="input field-sizing-content" rows={2} value={item.description} maxLength={LIMITS.text} onChange={(e) => edit(item.key, { description: e.target.value })} />
                  </Field>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="min-w-0 flex-1 basis-48 text-sm text-muted">{item.reason ? `Why: ${item.reason}` : ""}</span>
                  <span className="flex gap-2">
                    <button type="button" className="btn btn-sm" disabled={adding} onClick={() => change(without(new Set([item.key])))}>
                      Skip<span className="sr-only"> {item.title}</span>
                    </button>
                    <button type="button" className="btn btn-sm" disabled={adding || !item.title.trim()} onClick={() => accept([item])}>
                      Add<span className="sr-only"> {item.title}</span>
                    </button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Section>
  );
}
