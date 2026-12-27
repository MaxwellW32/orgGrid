"use client";

import { useState } from "react";
import { addComment, addStep, createDeliverable, createTask, setDeliverableDone, setTaskStatus, toggleStep, updateDeliverable, updateTask } from "@/actions/delivery";
import { ActionForm } from "@/components/action-form";
import { TASK_STATUS_LABEL, TASK_STATUSES, type TaskStatus } from "@/lib/constants";

type Option = { id: string; name: string };

/** Moves a task to another status; Blocked asks what is blocking it. */
export function StatusMenu({ taskId, status, compact = false }: { taskId: string; status: TaskStatus; compact?: boolean }) {
  const [next, setNext] = useState<TaskStatus>(status);
  return (
    <ActionForm action={setTaskStatus} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={taskId} />
      <label className="sr-only" htmlFor={`status-${taskId}`}>
        Status
      </label>
      <select id={`status-${taskId}`} name="status" className={`input ${compact ? "w-auto py-1 text-xs" : "w-44"}`} value={next} onChange={(e) => setNext(e.target.value as TaskStatus)}>
        {TASK_STATUSES.map((s) => (
          <option key={s} value={s}>
            {TASK_STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      {next === "blocked" && status !== "blocked" ? <input className="input w-56" name="blockedReason" placeholder="What's blocking it?" required /> : null}
      {next !== status ? <button className="btn btn-primary btn-sm">Move</button> : null}
    </ActionForm>
  );
}

function DueAndReason({ name, defaultValue, hadDue }: { name: string; defaultValue: string | null; hadDue: boolean }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const changed = hadDue && value !== (defaultValue ?? "");
  return (
    <>
      <label>
        <span className="label">Due</span>
        <input className="input" type="date" name={name} value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      {changed ? (
        <label className="basis-full">
          <span className="label">Why is the due date changing? (kept in the history)</span>
          <input className="input" name="reason" required />
        </label>
      ) : null}
    </>
  );
}

export function NewDeliverableForm({ projectId, people }: { projectId: string; people: Option[] }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
        Add deliverable
      </button>
    );
  }
  return (
    <ActionForm action={createDeliverable} className="flex w-full flex-wrap items-end gap-2" resetOnSuccess onDone={() => setOpen(false)}>
      <input type="hidden" name="projectId" value={projectId} />
      <label className="min-w-64 grow">
        <span className="label">Deliverable (from the SOW)</span>
        <input className="input" name="title" required autoFocus />
      </label>
      <label>
        <span className="label">Owner</span>
        <select className="input" name="ownerId" defaultValue="">
          <option value="">No owner yet</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">Due</span>
        <input className="input" type="date" name="dueDate" />
      </label>
      <label className="basis-full">
        <span className="label">Description (optional)</span>
        <textarea className="input" name="description" rows={2} />
      </label>
      <button className="btn btn-primary">Add</button>
      <button type="button" className="btn" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </ActionForm>
  );
}

export function EditDeliverableForm({ deliverable, people }: { deliverable: { id: string; title: string; description: string | null; ownerId: string | null; dueDate: string | null }; people: Option[] }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>
        Edit
      </button>
    );
  }
  return (
    <ActionForm action={updateDeliverable} className="flex w-full flex-wrap items-end gap-2 py-2" onDone={() => setOpen(false)}>
      <input type="hidden" name="id" value={deliverable.id} />
      <label className="min-w-64 grow">
        <span className="label">Deliverable</span>
        <input className="input" name="title" defaultValue={deliverable.title} required />
      </label>
      <label>
        <span className="label">Owner</span>
        <select className="input" name="ownerId" defaultValue={deliverable.ownerId ?? ""}>
          <option value="">No owner</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <DueAndReason name="dueDate" defaultValue={deliverable.dueDate} hadDue={deliverable.dueDate !== null} />
      <label className="basis-full">
        <span className="label">Description</span>
        <textarea className="input" name="description" rows={2} defaultValue={deliverable.description ?? ""} />
      </label>
      <button className="btn btn-primary btn-sm">Save</button>
      <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </ActionForm>
  );
}

export function DeliverableDoneButton({ id, done }: { id: string; done: boolean }) {
  return (
    <ActionForm action={setDeliverableDone} confirm={done ? "Reopen this deliverable?" : undefined}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="done" value={done ? "false" : "true"} />
      <button className={`btn btn-sm ${done ? "" : "btn-primary"}`}>{done ? "Reopen" : "Mark delivered"}</button>
    </ActionForm>
  );
}

export function NewTaskForm({ deliverableId, people }: { deliverableId: string; people: Option[] }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>
        Add task
      </button>
    );
  }
  return (
    <ActionForm action={createTask} className="flex w-full flex-wrap items-end gap-2 py-2" resetOnSuccess onDone={() => setOpen(false)}>
      <input type="hidden" name="deliverableId" value={deliverableId} />
      <label className="min-w-56 grow">
        <span className="label">Task</span>
        <input className="input" name="title" required autoFocus placeholder="e.g. Login: back end" />
      </label>
      <label>
        <span className="label">Assignee</span>
        <select className="input" name="assigneeId" defaultValue="">
          <option value="">Unassigned</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">Due</span>
        <input className="input" type="date" name="dueDate" />
      </label>
      <button className="btn btn-primary btn-sm">Add</button>
      <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </ActionForm>
  );
}

export function EditTaskForm({ task, people }: { task: { id: string; title: string; description: string | null; assigneeId: string | null; dueDate: string | null }; people: Option[] }) {
  return (
    <ActionForm action={updateTask} className="flex flex-wrap items-end gap-3 p-4">
      <input type="hidden" name="id" value={task.id} />
      <label className="min-w-64 grow">
        <span className="label">Task</span>
        <input className="input" name="title" defaultValue={task.title} required />
      </label>
      <label>
        <span className="label">Assignee</span>
        <select className="input" name="assigneeId" defaultValue={task.assigneeId ?? ""}>
          <option value="">Unassigned</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <DueAndReason name="dueDate" defaultValue={task.dueDate} hadDue={task.dueDate !== null} />
      <label className="basis-full">
        <span className="label">Description</span>
        <textarea className="input" name="description" rows={3} defaultValue={task.description ?? ""} />
      </label>
      <button className="btn btn-primary">Save changes</button>
    </ActionForm>
  );
}

export function StepToggle({ id, label, done, disabled }: { id: string; label: string; done: boolean; disabled: boolean }) {
  return (
    <ActionForm action={toggleStep}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="done" value={done ? "false" : "true"} />
      <button type="submit" disabled={disabled} className="flex items-center gap-2 text-left text-sm disabled:cursor-default">
        <span aria-hidden className={`inline-flex size-4 items-center justify-center rounded border ${done ? "border-[#0A1033] bg-ok text-white" : "border-line bg-surface"}`}>
          {done ? "✓" : ""}
        </span>
        <span className={done ? "text-muted line-through" : ""}>{label}</span>
        <span className="sr-only">{done ? "(done, click to untick)" : "(not done, click to tick)"}</span>
      </button>
    </ActionForm>
  );
}

export function AddStepForm({ taskId }: { taskId: string }) {
  return (
    <ActionForm action={addStep} className="flex gap-2" resetOnSuccess>
      <input type="hidden" name="taskId" value={taskId} />
      <input className="input" name="label" placeholder="Add a step" required aria-label="New step" />
      <button className="btn btn-sm">Add</button>
    </ActionForm>
  );
}

export function CommentForm({ taskId }: { taskId: string }) {
  return (
    <ActionForm action={addComment} className="space-y-2 p-4" resetOnSuccess>
      <input type="hidden" name="taskId" value={taskId} />
      <label className="block">
        <span className="label">Comment</span>
        <textarea className="input" name="body" rows={3} required placeholder="Progress, questions, what changed" />
      </label>
      <button className="btn btn-primary btn-sm">Post</button>
    </ActionForm>
  );
}
