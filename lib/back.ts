// The arrow at the top of a page goes back to where the person was, not to a fixed page. This works out where that is from
// the tab's own history. Pure, so it can be tested; components/back-button.tsx reads the browser's history.

/** One entry of the tab's history. The address is null where the browser won't say. */
export type Visit = { key: string; url: string | null };

/** `steps` back in the history, and what to call the page there: "Back to …". */
export type Way = { steps: number; href: string; label: string };

/** What each page is called after "Back to". The first that fits. */
const NAMES: [RegExp, string][] = [
  [/^\/home$/, "Home"],
  [/^\/my-tasks$/, "My tasks"],
  [/^\/plan$/, "Weekly schedule"],
  [/^\/requests$/, "Requests"],
  [/^\/projects$/, "Projects"],
  [/^\/projects\/[^/]+$/, "the project"],
  [/^\/projects\/[^/]+\/board$/, "the task board"],
  [/^\/projects\/[^/]+\/setup$/, "planning"],
  [/^\/reports$/, "Reports"],
  [/^\/reports\/people\/[^/]+$/, "the track record"],
  [/^\/organizations$/, "Clients"],
  [/^\/organizations\/[^/]+$/, "the client"],
  [/^\/people$/, "People"],
  [/^\/people\/[^/]+$/, "the profile"],
  [/^\/find$/, "Find people"],
  [/^\/org-chart$/, "Reporting lines"],
  [/^\/admin$/, "Admin"],
  [/^\/admin\/skills$/, "Skills list"],
  [/^\/admin\/audit$/, "Change history"],
  [/^\/tasks\/[^/]+$/, "the task"],
];

/** Forms that are done with once they are sent: nobody wants to go back to an empty one. */
const PASSING = /^\/organizations\/[^/]+\/new-project$/;

const place = (visit: Visit): URL | null => (visit.url ? new URL(visit.url) : null);

/**
 * The last different page before this one, or null when there is none to name: the first page of the tab, a page opened
 * from the menu (`starts` holds the keys of those), or signing in just before. The same page with another filter or week
 * is not a different page.
 */
export function wayBack(visits: Visit[], index: number, starts: string[]): Way | null {
  const here = visits[index] && place(visits[index])?.pathname;
  if (!here || here === "/home") return null;
  for (let i = index; i >= 0; i--) {
    const at = place(visits[i]!);
    if (!at) return null;
    if (at.pathname === here) {
      if (starts.includes(visits[i]!.key)) return null;
      continue;
    }
    if (PASSING.test(at.pathname)) continue;
    const label = NAMES.find(([path]) => path.test(at.pathname))?.[1];
    return label ? { steps: index - i, href: at.pathname + at.search + at.hash, label } : null;
  }
  return null;
}
