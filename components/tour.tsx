"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TourStep } from "@/lib/tour";

/** Set for good once someone reaches the end. */
const doneKey = (userId: string) => `tour-done:${userId}`;
/** The last sign-in that has had its chance to open the tour. */
const offeredKey = (userId: string) => `tour-offered:${userId}`;

type SignIn = { userId: string; signIn: string };

/** In the layout: signing in to any page but Home uses up the offer, so going to Home later doesn't open the tour. */
export function TourOffer({ userId, signIn }: SignIn) {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === "/home") return;
    try {
      localStorage.setItem(offeredKey(userId), signIn);
    } catch {
      // Storage is off: the tour doesn't open by itself then either.
    }
  }, [pathname, userId, signIn]);
  return null;
}

type Spot = { top: number; left: number; width: number; height: number };

/** Where a step's menu item is, or null when the menu is folded away (a phone). */
function spotOf(href: string): Spot | null {
  const item = document.querySelector(`[data-tour="${CSS.escape(href)}"]`);
  if (!item?.checkVisibility()) return null;
  item.scrollIntoView({ block: "nearest" });
  const { top, left, width, height } = item.getBoundingClientRect();
  return { top, left, width, height };
}

const CARD_WIDTH = 384;
const EDGE = 16;

/** Just under the button, their right edges in line, and never off the screen. */
function cardUnder(button: HTMLElement): { top: number; left: number; width: number } {
  button.scrollIntoView({ block: "nearest" });
  const { bottom, right } = button.getBoundingClientRect();
  const screen = document.documentElement.clientWidth;
  const width = Math.min(CARD_WIDTH, screen - 2 * EDGE);
  return { top: bottom + 12, left: Math.max(EDGE, Math.min(right - width, screen - width - EDGE)), width };
}

/**
 * The walkthrough, at the top right of Home: opens by itself only when signing in lands on Home, once per sign-in, until
 * the person has been through it. "Take the tour" opens it any time. Its card stays under the button; on a computer the menu item it talks about is lit up as well.
 */
export function Tour({ userId, signIn, steps }: SignIn & { steps: TourStep[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [at, setAt] = useState<{ top: number; left: number; width: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const open = index !== null;
  const step = open ? steps[index] : undefined;

  const close = useCallback(
    (done: boolean) => {
      setIndex(null);
      try {
        if (done) localStorage.setItem(doneKey(userId), "1");
      } catch {
        // Storage is off: nothing to remember it in.
      }
      opener.current?.focus({ preventScroll: true });
    },
    [userId],
  );

  useEffect(() => {
    // In a timer, so React's double run in development doesn't use the offer up before the tour is open.
    const timer = setTimeout(() => {
      try {
        if (localStorage.getItem(doneKey(userId)) ?? localStorage.getItem("tour-off")) return;
        if (localStorage.getItem(offeredKey(userId)) === signIn) return;
        localStorage.setItem(offeredKey(userId), signIn);
      } catch {
        return;
      }
      setIndex(0);
    }, 0);
    return () => clearTimeout(timer);
  }, [userId, signIn]);

  useLayoutEffect(() => {
    if (!step) return;
    const place = () => {
      setSpot(spotOf(step.href));
      if (opener.current) setAt(cardUnder(opener.current));
    };
    place();
    card.current?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [step]);

  const last = index === steps.length - 1;
  return (
    <>
      <button ref={opener} type="button" className="btn" onClick={() => setIndex(0)}>
        Take the tour
      </button>
      {step && index !== null
        ? createPortal(
            <div
              className={`fixed inset-0 z-50 ${spot ? "" : "bg-ink/50"}`}
              onKeyDown={(event) => {
                if (event.key === "Escape") close(false);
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
                className="absolute rounded-lg bg-surface p-5 outline-none"
                style={at ?? undefined}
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
                  <button type="button" className="btn btn-primary" onClick={() => (last ? close(true) : setIndex(index + 1))}>
                    {last ? "Start" : "Next"}
                  </button>
                  {index > 0 ? (
                    <button type="button" className="btn" onClick={() => setIndex(index - 1)}>
                      Back
                    </button>
                  ) : null}
                  {last ? null : (
                    <button type="button" className="btn ml-auto" onClick={() => close(false)}>
                      Maybe later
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
