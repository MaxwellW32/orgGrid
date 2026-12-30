import "server-only";
import { today } from "@/lib/dates";
import { deliverablesOf } from "@/lib/dal/delivery";
import { allProjectsForChart, projectTeam, type ProjectRow } from "@/lib/dal/projects";
import { healthOf, type ProjectHealth } from "@/lib/health";
import { EVERYTHING, inScope, type Scope } from "@/lib/scope";

/** Every running project with how it is going: the report. Who may read each one's to-dos is the screen's to check. */
export async function runningProjectsHealth(scope: Scope = EVERYTHING): Promise<(ProjectRow & { health: ProjectHealth })[]> {
  const projects = (await allProjectsForChart()).filter(inScope(scope));
  const health = await projectsHealth(projects);
  return projects.map((p) => ({ ...p, health: health.get(p.id)! }));
}

export async function projectsHealth(projects: ProjectRow[]): Promise<Map<string, ProjectHealth>> {
  const ids = projects.map((p) => p.id);
  const day = today();
  const [deliverables, teams] = await Promise.all([deliverablesOf(ids), projectTeam(ids)]);
  return new Map(
    projects.map((project) => [
      project.id,
      healthOf({
        project,
        teamSize: (teams.get(project.id) ?? []).filter((m) => m.endDate === null || m.endDate >= day).length,
        deliverables: deliverables.filter((d) => d.projectId === project.id),
        today: day,
      }),
    ]),
  );
}
