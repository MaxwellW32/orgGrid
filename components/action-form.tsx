"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-result";

type Action = (form: FormData) => Promise<ActionResult<unknown>>;

const Pending = createContext(false);

/**
 * A form that runs a server action: shows its error under the form, a toast on success, and clears itself when
 * asked. Everything on screen refreshes because the actions revalidate (lib/forms.ts).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  confirm,
  onDone,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  confirm?: string;
  onDone?: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, run, pending] = useActionState(async (_previous: ActionResult<unknown> | null, form: FormData) => action(form), null);

  // The latest onDone, without re-running the effect below when a parent passes a new function each render.
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    if (!state?.ok) return;
    if (state.message) toast.success(state.message);
    if (resetOnSuccess) formRef.current?.reset();
    onDoneRef.current?.();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={formRef}
      className={className}
      aria-busy={pending}
      onSubmit={(event) => {
        // Submitted by hand rather than through <form action>, which would clear every field after each save
        // (React 19), losing what an edit form shows and what someone typed before an error.
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
        startTransition(() => run(data));
      }}
    >
      <Pending value={pending}>
        <fieldset disabled={pending} className="contents">
          {children}
        </fieldset>
      </Pending>
      {state && !state.ok ? (
        <p role="alert" className="col-span-full mt-2 w-full basis-full text-sm font-semibold text-danger">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

/** The form's button. Says "Saving…" while its action runs. */
export function SubmitButton({ children, className = "btn btn-primary" }: { children: ReactNode; className?: string }) {
  const pending = useContext(Pending);
  return (
    <button type="submit" className={className}>
      {pending ? "Saving…" : children}
    </button>
  );
}

/** The last row of a form in a pop-up: what it does, and a way out. */
export function FormButtons({ submit, close }: { submit: string; close: () => void }) {
  return (
    <div className="col-span-full mt-1 flex flex-wrap gap-2">
      <SubmitButton>{submit}</SubmitButton>
      <button type="button" className="btn" onClick={close}>
        Cancel
      </button>
    </div>
  );
}

/** A labelled field. `wide` takes the whole row of the form's grid. */
export function Field({ label, hint, wide = false, children }: { label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`block min-w-0 ${wide ? "col-span-full" : ""}`}>
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export const FORM_GRID = "grid gap-4 sm:grid-cols-2";

export function Choices({ items }: { items: { id: string; name: string }[] }) {
  return items.map((item) => (
    <option key={item.id} value={item.id}>
      {item.name}
    </option>
  ));
}
