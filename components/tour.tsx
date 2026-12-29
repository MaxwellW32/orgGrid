"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TourStep } from "@/lib/tour";

const seenKey = (userId: string) => `tour-seen:${userId}`;

type Spot = { top: number; left: number; width: number; height: number };

/** Where a step's menu item is, or null when the menu is folded away (a phone). */
function spotOf(href: string): Spot | null {
  const item = document.querySelector(`[data-tour="${CSS.escape(href)}"]`);
  if (!item?.checkVisibility()) return null;
  item.scrollIntoView({ block: "nearest" });
  const { top, left, width, height } = item.getBoundingClientRect();
  return { top, left, width, height };
}

/**
 * The first-time walkthrough: opens by itself once per person and browser on Home, and again from "Take the tour".
 * On a computer it points at the menu item it talks about; on a phone it is a card at the bottom.
 */
export function Tour({ userId, steps }: { userId: string; steps: TourStep[] }) {
  const pathname = usePathname();
  const [index, setIndex] = useState<number | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const open = index !== null;
  const step = open ? steps[index] : undefined;

  const finish = useCallback(() => {
    setIndex(null);
    try {
      localStorage.setItem(seenKey(userId), "1");
    } catch {
      // Storage is off: they will see it again next time.
    }
    opener.current?.focus({ preventScroll: true });
  }, [userId]);

  useEffect(() => {
    if (pathname !== "/home") return;
    let seen = true;
    try {
      seen = localStorage.getItem(seenKey(userId)) !== null || localStorage.getItem("tour-off") !== null;
    } catch {
      return;
    }
    if (seen) return;
    const timer = setTimeout(() => setIndex(0), 600);
    return () => clearTimeout(timer);
  }, [pathname, userId]);

  useLayoutEffect(() => {
    if (!step) return;
    const place = () => setSpot(spotOf(step.href));
    place();
    card.current?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [step]);

  const last = index === steps.length - 1;
  return (
    <>
      <button ref={opener} type="button" className="btn btn-sm" onClick={() => setIndex(0)}>
        Take the tour
      </button>
      {step && index !== null
        ? createPortal(
            <div
              className={`fixed inset-0 z-50 ${spot ? "" : "bg-ink/50"}`}
              onKeyDown={(event) => {
                if (event.key === "Escape") finish();
                if (event.key !== "Tab") return;
                // Keep Tab inside the card while it is open.
                const buttons = [...(card.current?.querySelectorAll("button") ?? [])];
                const edge = event.shiftKey ? buttons[0] : buttons.at(-1);
                if (document.activeElement !== edge && !(event.shiftKey && document.activeElement === card.current)) return;
                event.preventDefault();
                (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
              }}
            >
              {spot ? (
                <div
                  aria-hidden
                  className="absolute rounded-lg outline-2 outline-white"
                  style={{ ...spot, boxShadow: "0 0 0 200vmax color-mix(in srgb, var(--color-ink) 50%, transparent)" }}
                />
              ) : null}
              <div
                ref={card}
                role="dialog"
                aria-modal="true"
                aria-labelledby="tour-title"
                aria-describedby="tour-text"
                tabIndex={-1}
                className="absolute w-[calc(100%-2rem)] max-w-sm rounded-lg bg-surface p-5 outline-none"
                style={spot ? { left: spot.left + spot.width + 16, top: Math.max(16, Math.min(spot.top - 16, window.innerHeight - 260)) } : { left: 16, bottom: 16 }}
              >
                <div className="text-xs text-muted">
                  {index + 1} of {steps.length}
                </div>
                <h2 id="tour-title" className="h2 mt-1">
                  {step.title}
                </h2>
                <p id="tour-text" className="mt-2">
                  {step.text}
                </p>
                <div className="mt-5 flex items-center gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => (last ? finish() : setIndex(index + 1))}>
                    {last ? "Start" : "Next"}
                  </button>
                  {index > 0 ? (
                    <button type="button" className="btn" onClick={() => setIndex(index - 1)}>
                      Back
                    </button>
                  ) : null}
                  {last ? null : (
                    <button type="button" className="ml-auto px-2 py-1 text-muted hover:text-brand" onClick={finish}>
                      Skip
                    </button>
                  )}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
