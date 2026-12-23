"use client";

import { useState } from "react";
import { approveRequest, bookDirectly, changeAssignment, declineRequest, requestStaff, withdrawRequest } from "@/actions/staffing";
import { ActionForm } from "@/components/action-form";

export function ApproveDecline({ requestId }: { requestId: string }) {
  const [declining, setDeclining] = useState(false);
  if (declining) {
    return (
      <ActionForm action={declineRequest} className="flex flex-wrap items-center gap-2" onDone={() => setDeclining(false)}>
        <input type="hidden" name="id" value={requestId} />
        <input className="input w-56" name="note" placeholder="Why (the manager sees this)" required />
        <button className="btn btn-danger btn-sm">Decline</button>
        <button type="button" className="btn btn-sm" onClick={() => setDeclining(false)}>
          Cancel
        </button>
      </ActionForm>
    );
  }
  return (
    <div className="flex flex-wrap items-start gap-2">
      <ActionForm action={approveRequest}>
        <input type="hidden" name="id" value={requestId} />
        <button className="btn btn-primary btn-sm">Approve and book</button>
      </ActionForm>
      <button type="button" className="btn btn-sm" onClick={() => setDeclining(true)}>
        Decline…
      </button>
    </div>
  );
}

export function WithdrawButton({ requestId }: { requestId: string }) {
  return (
    <ActionForm action={withdrawRequest} confirm="Withdraw this request?">
      <input type="hidden" name="id" value={requestId} />
      <button className="btn btn-sm">Withdraw</button>
    </ActionForm>
  );
}

/** The manager's request: which of their projects, from when, until when, and a note for HR. */
export function RequestForm({ userId, projects, from, until, defaultProject }: { userId: string; projects: { id: string; name: string }[]; from: string; until: string | null; defaultProject?: string }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
        Request…
      </button>
    );
  }
  return (
    <ActionForm action={requestStaff} className="flex flex-wrap items-end gap-2" onDone={() => setOpen(false)}>
      <input type="hidden" name="userId" value={userId} />
      <label>
        <span className="label">Project</span>
        <select className="input" name="projectId" defaultValue={defaultProject ?? projects[0]?.id} required>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">From</span>
        <input className="input" type="date" name="startDate" defaultValue={from} required />
      </label>
      <label>
        <span className="label">Until (optional)</span>
        <input className="input" type="date" name="endDate" defaultValue={until ?? ""} />
      </label>
      <label className="grow">
        <span className="label">Note for HR</span>
        <input className="input" name="note" placeholder="What they'll work on" />
      </label>
      <button className="btn btn-primary btn-sm">Send to HR</button>
      <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </ActionForm>
  );
}

/** HR books someone straight onto a project. */
export function BookForm({ projectId, people, from }: { projectId: string; people: { id: string; name: string }[]; from: string }) {
  return (
    <ActionForm action={bookDirectly} className="flex flex-wrap items-end gap-2 px-4 py-3" resetOnSuccess>
      <input type="hidden" name="projectId" value={projectId} />
      <label className="min-w-48 grow">
        <span className="label">Person</span>
        <select className="input" name="userId" required defaultValue="">
          <option value="" disabled>
            Choose someone…
          </option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">From</span>
        <input className="input" type="date" name="startDate" defaultValue={from} required />
      </label>
      <label>
        <span className="label">Until (optional)</span>
        <input className="input" type="date" name="endDate" />
      </label>
      <button className="btn btn-primary">Book</button>
    </ActionForm>
  );
}

/** HR changes a booking's dates or ends it. */
export function AssignmentEditor({ id, startDate, endDate }: { id: string; startDate: string; endDate: string | null }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>
        Change dates
      </button>
    );
  }
  return (
    <ActionForm action={changeAssignment} className="flex flex-wrap items-end gap-2" onDone={() => setOpen(false)}>
      <input type="hidden" name="id" value={id} />
      <label>
        <span className="label">From</span>
        <input className="input" type="date" name="startDate" defaultValue={startDate} required />
      </label>
      <label>
        <span className="label">Until</span>
        <input className="input" type="date" name="endDate" defaultValue={endDate ?? ""} />
      </label>
      <button className="btn btn-primary btn-sm">Save</button>
      <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </ActionForm>
  );
}
