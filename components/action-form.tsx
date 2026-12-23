"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-result";

type Action = (form: FormData) => Promise<ActionResult<unknown>>;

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
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state && !state.ok ? (
        <p role="alert" className="mt-2 w-full basis-full text-sm font-semibold text-danger">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

export function SubmitButton({ children, className = "btn btn-primary" }: { children: ReactNode; className?: string }) {
  return (
    <button type="submit" className={className}>
      {children}
    </button>
  );
}
