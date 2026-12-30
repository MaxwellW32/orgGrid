"use client";

import { ChevronDown, Pencil, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { addComment, createDeliverable, createSubtask, createTask, setDeliverableDone, setTaskStatus, updateDeliverable, updateTask } from "@/actions/delivery";
import { ActionForm, Choices, Field, FORM_GRID, FormButtons, SubmitButton } from "@/components/action-form";
import { Dialog } from "@/components/dialog";
import { TASK_STATUS_LABEL, TASK_STATUSES, type TaskStatus } from "@/lib/constants";

type Option = { id: string; name: string };

/** Moves a task to another status; Blocked asks what is blocking it. */
export function StatusMenu({ taskId, status, title, onDone }: { taskId: string; status: TaskStatus; title: string; onDone?: () => void }) {
  const [next, setNext] = useState<TaskStatus>(status);
  return (
    <ActionForm action={setTaskStatus} className="flex flex-wrap items-center gap-2" onDone={onDone}>
      <input type="hidden" name="id" value={taskId} />
      <select name="status" aria-label={`Status of ${title}`} className="input w-auto text-sm" value={next} onChange={(e) => setNext(e.target.value as TaskStatus)}>
        <Choices items={TASK_STATUSES.map((s) => ({ id: s, name: TASK_STATUS_LABEL[s] }))} />
      </select>
      {next === "blocked" && status !== "blocked" ? <input className="input" name="blockedReason" aria-label="What's blocking it?" placeholder="What's blocking it?" required autoFocus /> : null}
      {next !== status ? <SubmitButton className="btn btn-primary btn-sm">Move</SubmitButton> : null}
    </ActionForm>
  );
}

/** A task's status in a list, for someone who may change it: opens the choices without leaving the list. */
export function StatusButton({ badge, ...task }: { taskId: string; status: TaskStatus; title: string; badge: ReactNode }) {
  return (
    <Dialog
      trigger={
        <>
          {badge}
          <ChevronDown aria-hidden size={16} className="text-muted group-hover/status:text-brand" />
        </>
      }
      label={`${TASK_STATUS_LABEL[task.status]}: change the status of ${task.title}`}
      title={task.title}
      className="group/status inline-flex items-center gap-0.5 pointer-coarse:-my-2 pointer-coarse:min-h-11"
    >
      {(close) => (
        <>
          <div className="label">Status</div>
          <StatusMenu {...task} onDone={close} />
        </>
      )}
    </Dialog>
  );
}

/** The quiet actions under a deliverable, so its name and tasks stay what the eye lands on. */
const QUIET = "inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-brand pointer-coarse:min-h-11";

function DueAndReason({ defaultValue }: { defaultValue: string | null }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const changed = defaultValue !== null && value !== defaultValue;
  return (
    <>
      <Field label="Due">
        <input className="input" type="date" name="dueDate" value={value} onChange={(e) => setValue(e.target.value)} />
      </Field>
      {changed ? (
        <Field label="Why is the due date changing?" hint="Kept in the history." wide>
          <input className="input" name="reason" required />
        </Field>
      ) : null}
    </>
  );
}

type DeliverableValues = { id: string; title: string; description: string | null; ownerId: string | null; dueDate: string | null };

function DeliverableFields({ deliverable, people }: { deliverable?: DeliverableValues; people: Option[] }) {
  return (
    <>
      <Field label="Deliverable" hint={deliverable ? undefined : "One item from the statement of work."} wide>
        <input className="input" name="title" defaultValue={deliverable?.title ?? ""} required autoFocus />
      </Field>
      <Field label="Owner">
        <select className="input" name="ownerId" defaultValue={deliverable?.ownerId ?? ""}>
          <option value="">No owner yet</option>
          <Choices items={people} />
        </select>
      </Field>
      <DueAndReason defaultValue={deliverable?.dueDate ?? null} />
      <Field label="Description (optional)" wide>
        <textarea className="input" name="description" rows={3} defaultValue={deliverable?.description ?? ""} />
      </Field>
    </>
  );
}

export function NewDeliverableForm({ projectId, people }: { projectId: string; people: Option[] }) {
  return (
    <Dialog trigger="Add deliverable" title="Add a deliverable" className="btn btn-primary btn-sm">
      {(close) => (
        <ActionForm action={createDeliverable} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="projectId" value={projectId} />
          <DeliverableFields people={people} />
          <FormButtons submit="Add deliverable" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

export function EditDeliverableForm({ deliverable, people }: { deliverable: DeliverableValues; people: Option[] }) {
  return (
    <Dialog trigger={<><Pencil aria-hidden size={16} />Edit deliverable</>} label={`Edit deliverable ${deliverable.title}`} title="Edit deliverable" className={QUIET}>
      {(close) => (
        <ActionForm action={updateDeliverable} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="id" value={deliverable.id} />
          <DeliverableFields deliverable={deliverable} people={people} />
          <FormButtons submit="Save" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

export function DeliverableDoneButton({ id, done, primary }: { id: string; done: boolean; primary: boolean }) {
  return (
    <ActionForm action={setDeliverableDone} confirm={done ? "Reopen this deliverable?" : undefined}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="done" value={done ? "false" : "true"} />
      <SubmitButton className={`btn btn-sm ${primary ? "btn-primary" : ""}`}>{done ? "Reopen" : "Mark delivered"}</SubmitButton>
    </ActionForm>
  );
}

function AssigneeField({ people, defaultValue }: { people: Option[]; defaultValue?: string | null }) {
  return (
    <Field label="Assignee">
      <select className="input" name="assigneeId" defaultValue={defaultValue ?? ""}>
        <option value="">Nobody yet</option>
        <Choices items={people} />
      </select>
    </Field>
  );
}

export function NewTaskForm({ deliverableId, deliverable, people }: { deliverableId: string; deliverable: string; people: Option[] }) {
  return (
    <Dialog trigger={<><Plus aria-hidden size={16} />Add task</>} label={`Add task to ${deliverable}`} title={`Add a task to ${deliverable}`} className={QUIET}>
      {(close) => (
        <ActionForm action={createTask} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="deliverableId" value={deliverableId} />
          <Field label="Task" wide>
            <input className="input" name="title" required autoFocus placeholder="e.g. Login: back end" />
          </Field>
          <AssigneeField people={people} />
          <DueAndReason defaultValue={null} />
          <FormButtons submit="Add task" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

/** Starts from the task's own person and due date. Without `people`, the subtask goes to whoever adds it. */
export function NewSubtaskForm({ task, people }: { task: { id: string; title: string; assigneeId: string | null; dueDate: string | null }; people?: Option[] }) {
  return (
    <Dialog trigger="Add subtask" title={`Add a subtask to ${task.title}`} className="btn btn-sm">
      {(close) => (
        <ActionForm action={createSubtask} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="parentTaskId" value={task.id} />
          <Field label="Subtask" hint={people ? undefined : "It will be yours to do."} wide>
            <input className="input" name="title" required autoFocus placeholder="e.g. Reset password email" />
          </Field>
          {people ? <AssigneeField people={people} defaultValue={task.assigneeId} /> : null}
          <Field label="Due">
            <input className="input" type="date" name="dueDate" defaultValue={task.dueDate ?? ""} />
          </Field>
          <FormButtons submit="Add subtask" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

export function EditTaskForm({ task, people, noun = "task" }: { noun?: "task" | "subtask"; task: { id: string; title: string; description: string | null; assigneeId: string | null; dueDate: string | null }; people: Option[] }) {
  return (
    <Dialog trigger={`Edit ${noun}`} title={`Edit ${noun}`}>
      {(close) => (
        <ActionForm action={updateTask} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="id" value={task.id} />
          <Field label={noun === "task" ? "Task" : "Subtask"} wide>
            <input className="input" name="title" defaultValue={task.title} required autoFocus />
          </Field>
          <AssigneeField people={people} defaultValue={task.assigneeId} />
          <DueAndReason defaultValue={task.dueDate} />
          <Field label="Description" wide>
            <textarea className="input" name="description" rows={4} defaultValue={task.description ?? ""} />
          </Field>
          <FormButtons submit="Save" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

export function CommentForm({ taskId }: { taskId: string }) {
  return (
    <ActionForm action={addComment} className="space-y-3 p-4" resetOnSuccess>
      <input type="hidden" name="taskId" value={taskId} />
      <Field label="Add a comment">
        <textarea className="input" name="body" rows={3} required placeholder="Progress, questions, what changed" />
      </Field>
      <SubmitButton className="btn">Post comment</SubmitButton>
    </ActionForm>
  );
}
