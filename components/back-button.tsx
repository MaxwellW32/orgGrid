"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore, type ComponentProps } from "react";
import { wayBack, type Visit, type Way } from "@/lib/back";

// The arrow at the top of a page, and the menu links that start afresh (lib/back.ts says where the arrow goes).

export type Crumb = { href: string; label: string };

/* Which entries of this tab's history were opened from the menu. */
const STARTS = "planhr.starts";
const STARTS_KEPT = 50;
const CHANGED = "planhr:starts";

/** The part used here of the browser's Navigation API, which TypeScript doesn't describe yet. */
type TabHistory = EventTarget & { currentEntry: (Visit & { index: number }) | null; entries: () => Visit[] };

/** The browser's own list of where this tab has been; older browsers have none, and get the link up instead. */
const tabHistory = (): TabHistory | undefined => (typeof window === "undefined" ? undefined : (window as { navigation?: TabHistory }).navigation);

function readStarts(): string[] {
  try {
    return (sessionStorage.getItem(STARTS) ?? "").split(",").filter(Boolean);
  } catch {
    return [];
  }
}

/** Remembers the page a menu link leads to, once the browser is there. */
function startAt(href: string) {
  const nav = tabHistory();
  if (!nav) return;
  const from = location.pathname;
  const arrived = () => {
    const at = nav.currentEntry;
    const path = at?.url ? new URL(at.url).pathname : null;
    if (path === from && path !== href) return; // Still on the old page.
    nav.removeEventListener("currententrychange", arrived);
    if (!at || path !== href) return;
    try {
      sessionStorage.setItem(STARTS, [at.key, ...readStarts().filter((key) => key !== at.key)].slice(0, STARTS_KEPT).join(","));
    } catch {
      return; // Storage is off: the arrow shows on menu pages too.
    }
    window.dispatchEvent(new Event(CHANGED));
  };
  nav.addEventListener("currententrychange", arrived);
}

/** A link in the menu: the page it opens is a new start, so it has no arrow. */
export function MenuLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string }) {
  return <Link {...props} href={href} onNavigate={() => startAt(href)} />;
}

function onMove(changed: () => void) {
  const nav = tabHistory();
  // The browser says so while Next is still putting the new page in place, when React takes no updates: a moment later.
  const moved = () => queueMicrotask(changed);
  nav?.addEventListener("currententrychange", moved);
  window.addEventListener(CHANGED, moved);
  return () => {
    nav?.removeEventListener("currententrychange", moved);
    window.removeEventListener(CHANGED, moved);
  };
}

function readWay(): string {
  const nav = tabHistory();
  const way = nav?.currentEntry ? wayBack(nav.entries(), nav.currentEntry.index, readStarts()) : null;
  return way ? JSON.stringify(way) : "";
}

/**
 * Back to where the person was, exactly as they left it, and the crumbs beside it. Opened from a link in an email or a new
 * tab there is nowhere to go back to, so it leads `up` instead.
 */
export function BackRow({ up, crumbs }: { up?: Crumb; crumbs: Crumb[] }) {
  const read = useSyncExternalStore(onMove, readWay, () => "");
  const way: Way | null = read ? JSON.parse(read) : null;
  const to = way ?? up;
  // One crumb that says what the arrow says already.
  const trail = crumbs.length === 1 && to?.href.split(/[?#]/)[0] === crumbs[0]!.href.split(/[?#]/)[0] ? [] : crumbs;
  if (!to && trail.length === 0) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      {to ? (
        <Link
          href={to.href}
          className="btn btn-sm max-w-full sm:max-w-80"
          onClick={(event) => {
            if (!way || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            window.history.go(-way.steps);
          }}
        >
          <ArrowLeft aria-hidden size={16} className="shrink-0" />
          <span className="truncate">Back to {to.label}</span>
        </Link>
      ) : null}
      {trail.length ? (
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {trail.map((crumb, i) => (
              <li key={crumb.href} className="flex items-center gap-2">
                {i ? <span aria-hidden>/</span> : null}
                <Link href={crumb.href} className="inline-flex items-center pointer-coarse:min-h-11 hover:text-brand hover:underline">
                  {crumb.label}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
    </div>
  );
}
