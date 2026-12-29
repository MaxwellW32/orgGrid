"use client";

import { X } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";

/**
 * A button that opens a pop-up: the browser's own <dialog>, so Escape, focus and the page behind are handled.
 * Forms get `close` to call when they are saved; a server component passes plain children.
 */
export function Dialog({
  trigger,
  title,
  children,
  className = "btn",
  label,
}: {
  trigger: ReactNode;
  title: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  className?: string;
  /** What a screen reader says for the button, when its own text isn't enough. */
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const titleId = `${id}-title`;
  // Found by id, not a ref: `close` is handed to the children while rendering.
  const close = () => (document.getElementById(id) as HTMLDialogElement | null)?.close();

  useEffect(() => {
    if (open) (document.getElementById(id) as HTMLDialogElement).showModal();
  }, [open, id]);

  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" aria-label={label} onClick={() => setOpen(true)}>
        {trigger}
      </button>
      {open ? (
        <dialog
          id={id}
          aria-labelledby={titleId}
          onClose={() => setOpen(false)}
          onClick={(event) => {
            // The dark area around it, or a link inside that goes somewhere else.
            if (event.target === event.currentTarget || (event.target as Element).closest("a")) close();
          }}
          className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-lg border border-line bg-surface p-0 text-left text-base font-normal whitespace-normal text-ink backdrop:bg-ink/50"
        >
          <div className="flex max-h-[85vh] flex-col">
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <h2 id={titleId} className="h2">
                {title}
              </h2>
              <button type="button" className="-m-2 rounded-md p-2 text-muted hover:text-brand" aria-label="Close" onClick={close}>
                <X aria-hidden size={20} />
              </button>
            </div>
            <div className="overflow-y-auto p-5">{typeof children === "function" ? children(close) : children}</div>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
