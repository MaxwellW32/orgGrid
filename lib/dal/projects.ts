import "server-only";
import { and, asc, desc, eq, exists, inArray, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, type DbOrTx } from "@/db";
import { assignments, deliverables, organizations, projects, sowDocuments, tasks, users } from "@/db/schema";
import { GuardError } from "@/lib/action-result";
import type { ProjectStatus } from "@/lib/constants";
import { today } from "@/lib/dates";
import { canRequestStaff, canStaff, canViewProject, type ProjectAccess, type Viewer } from "@/lib/permissions";

export type ProjectRow = {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  startDate: string;
  endDate: string | null;
  organizationId: string;
  organizationName: string;
  managerId: string | null;
  managerName: string | null;
  managerTitle: string | null;
};

const manager = alias(users, "manager");

const projectSelection = {
  id: projects.id,
  name: projects.name,
  description: projects.description,
  status: projects.status,
  startDate: projects.startDate,
  endDate: projects.endDate,
  organizationId: projects.organizationId,
  organizationName: organizations.name,
  managerId: projects.managerId,
  managerName: manager.name,
  managerTitle: manager.title,
};

function baseProjects(tx: DbOrTx = db) {
  return tx
    .select(projectSelection)
    .from(projects)
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .leftJoin(manager, eq(manager.id, projects.managerId));
}

/** The project and what the viewer may do on it; not found (never forbidden) when they may not see it. */
export async function loadProject(viewer: Viewer, projectId: string, tx: DbOrTx = db): Promise<{ project: ProjectRow; access: ProjectAccess }> {
  const [project] = await baseProjects(tx).where(eq(projects.id, projectId));
  if (!project) throw new GuardError("not_found");
  const [booked] = await tx
    .select({ id: assignments.id })
    .from(assignments)
    .where(and(eq(assignments.projectId, projectId), eq(assignments.userId, viewer.userId)))
    .limit(1);
  const access: ProjectAccess = { managerId: project.managerId, viewerBooked: Boolean(booked) };
  if (!canViewProject(viewer, access)) throw new GuardError("not_found");
  return { project, access };
}

/** Projects the viewer can open: all of them for HR and admins, their own for everyone else. */
export async function visibleProjects(viewer: Viewer, opts: { organizationId?: string; includeClosed?: boolean } = {}): Promise<ProjectRow[]> {
  const parts = [];
  if (opts.organizationId) parts.push(eq(projects.organizationId, opts.organizationId));
  if (!opts.includeClosed) parts.push(ne(projects.status, "closed"));
  if (viewer.role !== "hr" && viewer.role !== "admin") {
    parts.push(
      or(
        eq(projects.managerId, viewer.userId),
        exists(
          db
            .select({ one: sql`1` })
            .from(assignments)
            .where(and(eq(assignments.projectId, projects.id), eq(assignments.userId, viewer.userId))),
        ),
      )!,
    );
  }
  return baseProjects().where(parts.length ? and(...parts) : undefined).orderBy(asc(organizations.name), asc(projects.name));
}

/** Which projects the viewer may open, closed ones too: lists that name other people's projects link only these. */
export async function openableProjects(viewer: Viewer): Promise<(projectId: string) => boolean> {
  if (viewer.role === "hr" || viewer.role === "admin") return () => true;
  const ids = new Set((await visibleProjects(viewer, { includeClosed: true })).map((p) => p.id));
  return (projectId) => ids.has(projectId);
}

/** Every project of an organization with only what the org chart shows (names, manager, team size). */
export async function allProjectsForChart(): Promise<ProjectRow[]> {
  return baseProjects().where(ne(projects.status, "closed")).orderBy(asc(organizations.name), asc(projects.name));
}

/** The Projects page: every running project by name (as on the org chart), and the completed ones the viewer may open. */
export async function listProjects(viewer: Viewer): Promise<ProjectRow[]> {
  const [running, mine] = await Promise.all([allProjectsForChart(), visibleProjects(viewer, { includeClosed: true })]);
  return [...new Map([...running, ...mine].map((p) => [p.id, p])).values()];
}

export type TeamMember = { assignmentId: string; userId: string; name: string; title: string | null; startDate: string; endDate: string | null; current: boolean };

/** Who is booked on the project, current and upcoming first, then past. */
export async function projectTeam(projectIds: string[]): Promise<Map<string, TeamMember[]>> {
  const map = new Map<string, TeamMember[]>();
  if (projectIds.length === 0) return map;
  const day = today();
  const rows = await db
    .select({
      projectId: assignments.projectId,
      assignmentId: assignments.id,
      userId: users.id,
      name: users.name,
      title: users.title,
      startDate: assignments.startDate,
      endDate: assignments.endDate,
    })
    .from(assignments)
    .innerJoin(users, eq(users.id, assignments.userId))
    .where(inArray(assignments.projectId, projectIds))
    .orderBy(asc(users.name));
  for (const row of rows) {
    const list = map.get(row.projectId) ?? [];
    list.push({ ...row, current: row.startDate <= day && (row.endDate === null || row.endDate >= day) });
    map.set(row.projectId, list);
  }
  return map;
}

export type ProjectProgress = { deliverables: number; deliverablesDone: number; overdueDeliverables: number; openTasks: number; overdueTasks: number };

export async function projectProgress(projectIds: string[]): Promise<Map<string, ProjectProgress>> {
  const map = new Map<string, ProjectProgress>();
  if (projectIds.length === 0) return map;
  const day = today();
  const d = await db
    .select({
      projectId: deliverables.projectId,
      total: sql<number>`count(*)::int`,
      done: sql<number>`count(*) filter (where ${deliverables.state} = 'done')::int`,
      overdue: sql<number>`count(*) filter (where ${deliverables.state} = 'open' and ${deliverables.dueDate} < ${day})::int`,
    })
    .from(deliverables)
    .where(inArray(deliverables.projectId, projectIds))
    .groupBy(deliverables.projectId);
  const t = await db
    .select({
      projectId: tasks.projectId,
      open: sql<number>`count(*) filter (where ${tasks.status} <> 'done')::int`,
      overdue: sql<number>`count(*) filter (where ${tasks.status} <> 'done' and ${tasks.dueDate} < ${day})::int`,
    })
    .from(tasks)
    .where(inArray(tasks.projectId, projectIds))
    .groupBy(tasks.projectId);
  for (const id of projectIds) map.set(id, { deliverables: 0, deliverablesDone: 0, overdueDeliverables: 0, openTasks: 0, overdueTasks: 0 });
  for (const row of d) Object.assign(map.get(row.projectId)!, { deliverables: row.total, deliverablesDone: row.done, overdueDeliverables: row.overdue });
  for (const row of t) Object.assign(map.get(row.projectId)!, { openTasks: row.open, overdueTasks: row.overdue });
  return map;
}

export async function currentSow(projectId: string) {
  const [doc] = await db
    .select({ id: sowDocuments.id, fileName: sowDocuments.fileName, size: sowDocuments.size, createdAt: sowDocuments.createdAt, uploadedBy: users.name })
    .from(sowDocuments)
    .leftJoin(users, eq(users.id, sowDocuments.uploadedById))
    .where(eq(sowDocuments.projectId, projectId))
    .orderBy(desc(sowDocuments.createdAt))
    .limit(1);
  return doc ?? null;
}

export async function listOrganizations() {
  return db
    .select({
      id: organizations.id,
      name: organizations.name,
      industry: organizations.industry,
      contactName: organizations.contactName,
      contactEmail: organizations.contactEmail,
      projects: sql<number>`(select count(*)::int from ${projects} where ${projects.organizationId} = ${organizations}.id and ${projects.status} <> 'closed')`,
    })
    .from(organizations)
    .orderBy(asc(organizations.name));
}

export async function getOrganization(id: string) {
  const [org] = await db.select().from(organizations).where(eq(organizations.id, id));
  if (!org) throw new GuardError("not_found");
  return org;
}

/** People who can lead a project: active managers, for HR's pickers. */
export async function managers() {
  return db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.role, "manager"), eq(users.active, true)))
    .orderBy(asc(users.name));
}

/** The running projects the viewer can put someone on: all of them for HR and admins, a manager's own. */
export async function projectsToStaff(viewer: Viewer): Promise<{ id: string; name: string }[]> {
  const mine = (await visibleProjects(viewer)).filter((p) => canStaff(viewer) || canRequestStaff(viewer, { managerId: p.managerId, viewerBooked: false }));
  return mine.map((p) => ({ id: p.id, name: `${p.name} (${p.organizationName})` }));
}
