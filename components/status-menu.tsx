"use client";

import { Check, ChevronDown, Circle, CircleAlert, CircleCheck, CircleDot } from "lucide-react";
import { useEffect, useId, useOptimistic, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { setTaskStatus } from "@/actions/delivery";
import { TaskStatusBadge } from "@/components/ui";
import { ERR } from "@/lib/action-result";
import { LIMITS, TASK_STATUS_LABEL, TASK_STATUSES, type TaskStatus } from "@/lib/constants";

const ICON: Record<TaskStatus, { icon: typeof Circle; tone: string }> = {
  todo: { icon: Circle, tone: "text-muted" },
  in_progress: { icon: CircleDot, tone: "text-brand" },
  blocked: { icon: CircleAlert, tone: "text-danger" },
  done: { icon: CircleCheck, tone: "text-ok" },
};

/** Under the button and level with its left edge, kept on the screen; above it when there is no room below. */
function place(menu: HTMLElement, button: HTMLElement) {
  const at = button.getBoundingClientRect();
  const above = innerHeight - at.bottom < 240 && at.top > innerHeight - at.bottom;
  menu.style.left = `${Math.max(8, Math.min(at.left, innerWidth - 240 - 8))}px`;
  menu.style.top = above ? "auto" : `${at.bottom + 4}px`;
  menu.style.bottom = above ? `${innerHeight - at.top + 4}px` : "auto";
}

/**
 * A task's status, for someone who may change it: press it, pick another, and it is saved. Blocked first asks what is
 * blocking it. Everyone else gets a plain TaskStatusBadge. The browser's own popover, so no list can cut it off.
 */
export function StatusMenu({ taskId, status, title, openSubtasks }: { taskId: string; status: TaskStatus; title: string; openSubtasks: number }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [shown, show] = useOptimistic(status);
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!open) return;
    const follow = () => {
      if (menu.current && button.current) place(menu.current, button.current);
    };
    addEventListener("scroll", follow, true);
    addEventListener("resize", follow);
    return () => {
      removeEventListener("scroll", follow, true);
      removeEventListener("resize", follow);
    };
  }, [open]);

  const save = (next: TaskStatus, blockedReason = "") => {
    menu.current?.hidePopover();
    if (next === shown) return;
    start(async () => {
      show(next);
      const form = new FormData();
      form.set("id", taskId);
      form.set("status", next);
      form.set("blockedReason", blockedReason);
      try {
        const result = await setTaskStatus(form);
        if (!result.ok) toast.error(result.error);
        else if (result.message) toast.success(result.message);
      } catch {
        toast.error(ERR.server);
      }
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (asking) return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitemradio]")];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    items.at(to % items.length)?.focus();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-busy={pending}
        aria-label={`${TASK_STATUS_LABEL[shown]}: change the status of ${title}`}
        className="group/status inline-flex items-center rounded text-left aria-busy:opacity-70 pointer-coarse:-my-2.5 pointer-coarse:min-h-11"
      >
        <TaskStatusBadge status={shown} className="outline-current group-hover/status:outline group-aria-expanded/status:outline">
          <ChevronDown aria-hidden size={14} className="-mr-0.5" />
        </TaskStatusBadge>
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role={asking ? "dialog" : "menu"}
        aria-label={asking ? `What's blocking ${title}?` : `Status of ${title}`}
        className="fixed inset-auto m-0 w-60 rounded-lg border border-line bg-surface p-1.5 text-left text-sm font-normal text-ink shadow-[0_18px_44px_color-mix(in_srgb,var(--color-ink)_20%,transparent)]"
        onKeyDown={onKeyDown}
        onBeforeToggle={(event) => {
          const opening = event.newState === "open";
          if (opening && button.current) place(event.currentTarget, button.current);
          setOpen(opening);
          setAsking(false);
        }}
        onToggle={(event) => {
          if (event.newState === "open") event.currentTarget.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
        }}
      >
        {!open ? null : asking ? (
          <form
            className="p-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              const reason = String(new FormData(event.currentTarget).get("reason")).trim();
              if (reason) save("blocked", reason);
            }}
          >
            <label className="block">
              <span className="label">What&apos;s blocking it?</span>
              <textarea className="input field-sizing-content" name="reason" rows={2} maxLength={LIMITS.text} required autoFocus />
            </label>
            <div className="mt-2 flex gap-2">
              <button type="submit" className="btn btn-primary btn-sm">
                Mark blocked
              </button>
              <button type="button" className="btn btn-sm" onClick={() => menu.current?.hidePopover()}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          TASK_STATUSES.map((s) => {
            const { icon: Icon, tone } = ICON[s];
            const waits = s === "done" && shown !== "done" && openSubtasks > 0;
            return (
              <button
                key={s}
                type="button"
                role="menuitemradio"
                aria-checked={s === shown}
                aria-disabled={waits}
                tabIndex={s === shown ? 0 : -1}
                className="flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left font-semibold hover:bg-brand-soft focus-visible:bg-brand-soft focus-visible:outline-none aria-disabled:cursor-not-allowed aria-disabled:text-muted aria-disabled:hover:bg-surface pointer-coarse:min-h-11"
                onClick={() => {
                  if (waits) return;
                  if (s === "blocked" && shown !== "blocked") setAsking(true);
                  else save(s);
                }}
              >
                <Icon aria-hidden size={18} className={`shrink-0 ${waits ? "" : tone}`} />
                <span className="flex-1">
                  {TASK_STATUS_LABEL[s]}
                  {waits ? <span className="block text-xs font-normal">{openSubtasks === 1 ? "Finish its open subtask first" : `Finish its ${openSubtasks} open subtasks first`}</span> : null}
                </span>
                {s === shown ? <Check aria-hidden size={18} className="shrink-0 text-brand" /> : null}
              </button>
            );
          })
        )}
      </div>
    </>
  );
}
