// What the two pickers at the top left are set to: every client, one client, or one of its projects. The pages listed in
// FOLLOWS show only that. Pure, so it can be tested; lib/dal/scope.ts reads it for a viewer.

export type Scope = { clientId: string | null; projectId: string | null };

export const EVERYTHING: Scope = { clientId: null, projectId: null };

/** Kept in a cookie, so the pages the server draws can follow it. */
export const SCOPE_COOKIE = "planhr.scope";

/** Starts with whose choice it is: the next person to sign in on the same browser starts with every client. */
export const scopeCookie = (userId: string, scope: Scope): string => [userId, scope.clientId ?? "", scope.projectId ?? ""].join(".");

export function parseScopeCookie(userId: string, value: string | undefined): Scope {
  const [owner, clientId, projectId] = (value ?? "").split(".");
  return owner === userId ? { clientId: clientId || null, projectId: projectId || null } : EVERYTHING;
}

type Client = { id: string };
type Project = { id: string; organizationId: string };

/** Only what the person can still pick: a project that was completed falls back to its client, a client that is gone to all. */
export function validScope(scope: Scope, clients: Client[], projects: Project[]): Scope {
  const project = projects.find((p) => p.id === scope.projectId);
  if (project) return { clientId: project.organizationId, projectId: project.id };
  return { clientId: clients.some((c) => c.id === scope.clientId) ? scope.clientId : null, projectId: null };
}

export function inScope(scope: Scope): (project: Project) => boolean {
  return (p) => (scope.projectId ? p.id === scope.projectId : !scope.clientId || p.organizationId === scope.clientId);
}

/** The pages that follow the pickers. */
const FOLLOWS = ["/home", "/my-tasks", "/plan", "/requests", "/projects", "/reports"];

/** Where a choice leads: nowhere on a page that follows it, otherwise to somewhere that shows what was chosen. */
export function pageAfterPick(pathname: string, scope: Scope): string | null {
  const section = `/${pathname.split("/")[1] ?? ""}`;
  // The list of projects goes by client only, so a project is opened from there; so it is from Home.
  if (scope.projectId) return FOLLOWS.includes(pathname) && pathname !== "/home" && pathname !== "/projects" ? null : `/projects/${scope.projectId}`;
  if (FOLLOWS.includes(pathname)) return null;
  if (section === "/projects" || section === "/tasks") return "/projects";
  if (!scope.clientId) return null;
  return section === "/organizations" && pathname !== section ? `/organizations/${scope.clientId}` : "/home";
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Every word that was typed is somewhere in the texts. */
export function matches(typed: string, ...texts: (string | null | undefined)[]): boolean {
  const all = plain(texts.filter(Boolean).join(" "));
  return plain(typed).split(/\s+/).every((word) => all.includes(word));
}

/** How many of a list show before scrolling, and how many recent ones go first. */
export const SHOWN = 4;

/** The ones used lately first, then the others in the order they came. A list that fits without scrolling stays as it is. */
export function recentFirst<T extends { id: string }>(items: T[], recentIds: string[]): { recent: T[]; rest: T[] } {
  if (items.length <= SHOWN) return { recent: [], rest: items };
  const recent = recentIds.flatMap((id) => items.find((item) => item.id === id) ?? []).slice(0, SHOWN);
  return { recent, rest: items.filter((item) => !recent.includes(item)) };
}
