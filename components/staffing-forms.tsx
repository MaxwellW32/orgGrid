"use client";

import { useState } from "react";
import { approveRequest, bookDirectly, changeAssignment, declineRequest, requestStaff, withdrawRequest } from "@/actions/staffing";
import { ActionForm, Choices, Field, FORM_GRID, FormButtons, SubmitButton } from "@/components/action-form";
import { Dialog } from "@/components/dialog";

type Option = { id: string; name: string };

export function ApproveDecline({ requestId, person }: { requestId: string; person: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionForm action={approveRequest}>
        <input type="hidden" name="id" value={requestId} />
        <SubmitButton className="btn btn-primary btn-sm">Approve and book</SubmitButton>
      </ActionForm>
      <Dialog trigger="Decline" title={`Decline the request for ${person}`} className="btn btn-sm">
        {(close) => (
          <ActionForm action={declineRequest} className={FORM_GRID} onDone={close}>
            <input type="hidden" name="id" value={requestId} />
            <Field label="Why?" hint="The manager sees this." wide>
              <textarea className="input" name="note" rows={3} required autoFocus />
            </Field>
            <FormButtons submit="Decline request" close={close} />
          </ActionForm>
        )}
      </Dialog>
    </div>
  );
}

export function WithdrawButton({ requestId }: { requestId: string }) {
  return (
    <ActionForm action={withdrawRequest} confirm="Withdraw this request?">
      <input type="hidden" name="id" value={requestId} />
      <SubmitButton className="btn btn-sm">Withdraw</SubmitButton>
    </ActionForm>
  );
}

function DateRange({ from, until }: { from: string; until?: string | null }) {
  const [start, setStart] = useState(from);
  return (
    <>
      <Field label="From">
        <input className="input" type="date" name="startDate" value={start} onChange={(e) => setStart(e.target.value)} required />
      </Field>
      <Field label="Until (optional)" hint="Leave empty to stay until the project ends.">
        <input className="input" type="date" name="endDate" defaultValue={until ?? ""} min={start} />
      </Field>
    </>
  );
}

/**
 * Puts a person on a project: HR and admins book them, a manager asks HR (`mode`). Which project is the choice.
 */
export function PlacePerson({
  mode,
  person,
  projects,
  from,
  until,
  defaultProject,
  className = "btn btn-primary btn-sm",
}: {
  mode: "book" | "request";
  person: Option;
  projects: Option[];
  from: string;
  until?: string | null;
  defaultProject?: string;
  className?: string;
}) {
  const first = person.name.split(" ")[0];
  const book = mode === "book";
  return (
    <Dialog trigger={book ? `Book ${first}` : `Request ${first}`} title={book ? `Book ${person.name}` : `Ask HR for ${person.name}`} className={className}>
      {(close) => (
        <ActionForm action={book ? bookDirectly : requestStaff} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="userId" value={person.id} />
          <Field label="Project" wide>
            <select className="input" name="projectId" defaultValue={defaultProject ?? (projects.length === 1 ? projects[0].id : "")} required>
              <option value="" disabled>
                Choose a project…
              </option>
              <Choices items={projects} />
            </select>
          </Field>
          <DateRange from={from} until={until} />
          {book ? null : (
            <Field label="Note for HR" wide>
              <input className="input" name="note" placeholder="What they'll work on" />
            </Field>
          )}
          <FormButtons submit={book ? "Book" : "Send to HR"} close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

/** HR books someone straight onto a project. */
export function BookForm({ projectId, people, from }: { projectId: string; people: Option[]; from: string }) {
  return (
    <Dialog trigger="Book someone" title="Book someone on this project" className="btn btn-sm">
      {(close) => (
        <ActionForm action={bookDirectly} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="projectId" value={projectId} />
          <Field label="Person" hint="Whoever is free soonest is first." wide>
            <select className="input" name="userId" required defaultValue="">
              <option value="" disabled>
                Choose someone…
              </option>
              <Choices items={people} />
            </select>
          </Field>
          <DateRange from={from} />
          <FormButtons submit="Book" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

/** HR changes a booking's dates or ends it. */
export function AssignmentEditor({ id, person, startDate, endDate }: { id: string; person: string; startDate: string; endDate: string | null }) {
  return (
    <Dialog trigger="Dates" label={`Change ${person}'s dates`} title={`${person}'s dates`} className="btn btn-sm">
      {(close) => (
        <ActionForm action={changeAssignment} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="id" value={id} />
          <DateRange from={startDate} until={endDate} />
          <FormButtons submit="Save" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}
