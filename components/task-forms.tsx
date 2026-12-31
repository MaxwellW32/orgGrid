"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { addComment, createDeliverable, createSubtask, createTask, setDeliverableDone, updateDeliverable, updateTask } from "@/actions/delivery";
import { ActionForm, Choices, Field, FORM_GRID, FormButtons, SubmitButton } from "@/components/action-form";
import { DescriptionField } from "@/components/description-field";
import { Dialog } from "@/components/dialog";

type Option = { id: string; name: string };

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
          <DescriptionField target={{ deliverableId }} required />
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
          <DescriptionField target={{ parentTaskId: task.id }} />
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

/** `describe` opens it at the description, for a task that has none yet. */
export function EditTaskForm({ task, people, noun = "task", describe = false }: { noun?: "task" | "subtask"; describe?: boolean; task: { id: string; title: string; description: string | null; assigneeId: string | null; dueDate: string | null }; people: Option[] }) {
  return (
    <Dialog trigger={describe ? "Add a description" : `Edit ${noun}`} title={`Edit ${noun}`} className={describe ? "btn btn-sm" : "btn"}>
      {(close) => (
        <ActionForm action={updateTask} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="id" value={task.id} />
          <Field label={noun === "task" ? "Task" : "Subtask"} wide>
            <input className="input" name="title" defaultValue={task.title} required autoFocus={!describe} />
          </Field>
          {/* Older tasks may have none: changing their date shouldn't be held up by it. */}
          <DescriptionField target={{ taskId: task.id }} defaultValue={task.description} required={noun === "task" && task.description !== null} autoFocus={describe} />
          <AssigneeField people={people} defaultValue={task.assigneeId} />
          <DueAndReason defaultValue={task.dueDate} />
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
