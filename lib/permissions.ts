import type { Role } from "@/lib/constants";

// Every permission decision, as pure functions of the viewer and the thing (unit-tested in permissions.test.ts).
// Screens use them to hide what a person cannot do; actions call them again before writing.

export type Viewer = { userId: string; role: Role; name: string; email: string };

export type ProjectAccess = {
  managerId: string | null;
  /** Whether the viewer is or was booked on the project. */
  viewerBooked: boolean;
};

const isHrOrAdmin = (v: Viewer) => v.role === "hr" || v.role === "admin";

/** Users, roles, reporting lines, the skills catalogue, the full audit log. */
export const canAdminister = (v: Viewer) => v.role === "admin";

/** Organizations, projects, managers, SOW uploads. */
export const canManageClients = isHrOrAdmin;

/** Approve or decline requests, book people directly, change or end bookings. */
export const canStaff = isHrOrAdmin;

/** Search people by skill and availability. */
export const canSearchSkills = (v: Viewer) => v.role !== "staff";

export const canSeeReports = (v: Viewer) => v.role !== "staff";

export function canSeePersonReport(v: Viewer, userId: string): boolean {
  return canSeeReports(v) || v.userId === userId;
}

export function canViewProject(v: Viewer, p: ProjectAccess): boolean {
  return isHrOrAdmin(v) || p.managerId === v.userId || p.viewerBooked;
}

/** Break the SOW into deliverables and tasks, assign them, tick deliverables done. */
export function canPlanProject(v: Viewer, p: ProjectAccess): boolean {
  return isHrOrAdmin(v) || (v.role === "manager" && p.managerId === v.userId);
}

/** Ask HR for a person on this project. */
export function canRequestStaff(v: Viewer, p: ProjectAccess): boolean {
  return v.role === "manager" && p.managerId === v.userId;
}

/** Status, progress, steps and comments on a task: whoever plans the project, and the task's assignee. */
export function canWorkOnTask(v: Viewer, p: ProjectAccess, task: { assigneeId: string | null }): boolean {
  return canPlanProject(v, p) || task.assigneeId === v.userId;
}

/** Comment on a task: anyone who can see the project. */
export const canCommentOnTask = canViewProject;

/** A person's skills: themselves, HR and admins. */
export function canEditSkillsOf(v: Viewer, userId: string): boolean {
  return isHrOrAdmin(v) || v.userId === userId;
}

/** A request can be withdrawn by the manager who made it while it waits. */
export function canWithdrawRequest(v: Viewer, request: { requestedById: string | null; status: string }): boolean {
  return request.status === "pending" && (request.requestedById === v.userId || isHrOrAdmin(v));
}

export type NavItem = { href: string; label: string };

/** The navigation each role gets, in order. Home is role-specific (app/(app)/home). */
export function navFor(v: Viewer): NavItem[] {
  const items: NavItem[] = [{ href: "/home", label: "Home" }];
  items.push({ href: "/my-tasks", label: "My tasks" });
  if (v.role !== "staff") items.push({ href: "/plan", label: "Weekly plan" });
  items.push({ href: "/people", label: "People" });
  if (canSearchSkills(v)) items.push({ href: "/find", label: "Find people" });
  items.push({ href: "/org-chart", label: "Org chart" });
  items.push({ href: "/organizations", label: "Organizations" });
  if (v.role !== "staff") items.push({ href: "/requests", label: "Requests" });
  items.push({ href: v.role === "staff" ? `/reports/people/${v.userId}` : "/reports", label: v.role === "staff" ? "My record" : "Reports" });
  if (canAdminister(v)) items.push({ href: "/admin", label: "Admin" });
  return items;
}
