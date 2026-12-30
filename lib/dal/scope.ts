import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { projectsHealth } from "@/lib/dal/health";
import { listOrganizations, visibleProjects } from "@/lib/dal/projects";
import type { Health } from "@/lib/health";
import { canManageClients, canPickScope, type Viewer } from "@/lib/permissions";
import { EVERYTHING, parseScopeCookie, SCOPE_COOKIE, validScope, type Scope } from "@/lib/scope";

/** What the viewer can pick: every client and running project for HR and admins, a manager's own for a manager. */
const pickable = cache(async (viewer: Viewer) => {
  if (!canPickScope(viewer)) return { clients: [], projects: [] };
  const [projects, everyClient] = await Promise.all([visibleProjects(viewer), canManageClients(viewer) ? listOrganizations() : null]);
  const clients = everyClient ?? [...new Map(projects.map((p) => [p.organizationId, { id: p.organizationId, name: p.organizationName }])).values()];
  return { clients: clients.map(({ id, name }) => ({ id, name })), projects };
});

/** The names too, for a page to say what it is showing; `label` is null when that is everything. */
export type ViewerScope = Scope & { clientName: string | null; projectName: string | null; label: string | null };

/** What the pickers are set to, for the pages that follow them. Staff have no pickers, so everything. */
export const getScope = cache(async (viewer: Viewer): Promise<ViewerScope> => {
  const picked = parseScopeCookie(viewer.userId, (await cookies()).get(SCOPE_COOKIE)?.value);
  const { clients, projects } = picked.clientId || picked.projectId ? await pickable(viewer) : { clients: [], projects: [] };
  const scope = clients.length ? validScope(picked, clients, projects) : EVERYTHING;
  const clientName = clients.find((c) => c.id === scope.clientId)?.name ?? null;
  const projectName = projects.find((p) => p.id === scope.projectId)?.name ?? null;
  return { ...scope, clientName, projectName, label: [clientName, projectName].filter(Boolean).join(" · ") || null };
});

export type ClientChoice = { id: string; name: string; projects: number; offTrack: number };
export type ProjectChoice = { id: string; name: string; organizationId: string; clientName: string; health: Health };

/** The two lists in the pickers, with how each project is going. */
export async function pickerChoices(viewer: Viewer): Promise<{ clients: ClientChoice[]; projects: ProjectChoice[] }> {
  const { clients, projects } = await pickable(viewer);
  const health = await projectsHealth(projects);
  const rows = projects.map((p) => ({ id: p.id, name: p.name, organizationId: p.organizationId, clientName: p.organizationName, health: health.get(p.id)!.health }));
  return {
    projects: rows,
    clients: clients.map((c) => {
      const theirs = rows.filter((p) => p.organizationId === c.id);
      return { ...c, projects: theirs.length, offTrack: theirs.filter((p) => p.health === "off_track").length };
    }),
  };
}
