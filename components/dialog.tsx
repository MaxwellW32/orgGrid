"use client";

import { X } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";

/**
 * A button that opens a pop-up: the browser's own <dialog>, so Escape, focus and the page behind are handled.
 * Forms get `close` to call when they are saved or cancelled; a server component passes plain children.
 * Closing it any other way (the cross, Escape, the dark area) keeps what was typed for the next time it is opened.
 */
export function Dialog({
  trigger,
  title,
  children,
  className = "btn",
  label,
  fullScreen = false,
}: {
  trigger: ReactNode;
  title: ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  className?: string;
  /** What a screen reader says for the button, when its own text isn't enough. */
  label?: string;
  /** For something large to look at: it fills the screen, and its content fills it and scrolls by itself. */
  fullScreen?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [kept, setKept] = useState(false);
  const id = useId();
  const titleId = `${id}-title`;
  // Found by id, not a ref: `close` is handed to the children while rendering. What happened to it is on its data-*.
  const element = () => document.getElementById(id) as HTMLDialogElement | null;
  const dismiss = () => element()?.close();
  const close = () => {
    const dialog = element();
    if (!dialog) return;
    delete dialog.dataset.typed;
    dialog.close();
  };

  useEffect(() => {
    if (mounted) (document.getElementById(id) as HTMLDialogElement).showModal();
  }, [mounted, id]);

  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" aria-label={label} onClick={() => (mounted ? element()?.showModal() : setMounted(true))}>
        {trigger}
      </button>
      {mounted ? (
        <dialog
          id={id}
          aria-labelledby={titleId}
          onChange={(event) => {
            event.currentTarget.dataset.typed = "true";
          }}
          onClose={(event) => {
            const typed = event.currentTarget.dataset.typed === "true";
            setKept(typed);
            if (!typed) setMounted(false);
          }}
          onPointerDown={(event) => {
            event.currentTarget.dataset.pressed = event.target === event.currentTarget ? "outside" : "inside";
          }}
          onClick={(event) => {
            // The dark area around it, or a link inside that goes somewhere else. Selecting text and letting go outside
            // also counts as a click on the dark area, so the press has to have started there too.
            const outside = event.target === event.currentTarget && event.currentTarget.dataset.pressed === "outside";
            if (outside || (event.target as Element).closest("a")) dismiss();
          }}
          className={`m-auto w-[calc(100%-2rem)] ${fullScreen ? "h-[calc(100dvh-2rem)] max-h-none max-w-none" : "max-w-xl"} overflow-hidden rounded-lg border border-line bg-surface p-0 text-left text-base font-normal whitespace-normal text-ink backdrop:bg-ink/50`}
        >
          <div className={`flex flex-col ${fullScreen ? "h-full" : "max-h-[85vh]"}`}>
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <h2 id={titleId} className="h2">
                {title}
              </h2>
              <button type="button" className="-m-2 rounded-md p-2 text-muted hover:text-brand" aria-label="Close" onClick={dismiss}>
                <X aria-hidden size={20} />
              </button>
            </div>
            {kept ? (
              <p role="status" className="border-b border-line bg-brand-soft px-5 py-2 text-sm">
                What you typed is still here. Cancel clears it.
              </p>
            ) : null}
            <div className={fullScreen ? "flex min-h-0 flex-1 flex-col" : "overflow-y-auto p-5"}>{typeof children === "function" ? children(close) : children}</div>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
