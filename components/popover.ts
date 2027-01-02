import { useEffect, type RefObject } from "react";

/** Under the button and level with its left edge, kept on the screen; above it when there is no room below. */
export function place(menu: HTMLElement, button: HTMLElement, width: number) {
  const at = button.getBoundingClientRect();
  const above = innerHeight - at.bottom < 240 && at.top > innerHeight - at.bottom;
  menu.style.left = `${Math.max(8, Math.min(at.left, innerWidth - width - 8))}px`;
  menu.style.top = above ? "auto" : `${at.bottom + 4}px`;
  menu.style.bottom = above ? `${innerHeight - at.top + 4}px` : "auto";
}

/** Keeps an open menu at its button while the page scrolls or changes size. */
export function useFollow(open: boolean, menu: RefObject<HTMLElement | null>, button: RefObject<HTMLElement | null>, width: number) {
  useEffect(() => {
    if (!open) return;
    const follow = () => {
      if (menu.current && button.current) place(menu.current, button.current, width);
    };
    addEventListener("scroll", follow, true);
    addEventListener("resize", follow);
    return () => {
      removeEventListener("scroll", follow, true);
      removeEventListener("resize", follow);
    };
  }, [open, menu, button, width]);
}
