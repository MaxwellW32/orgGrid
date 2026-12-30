import { COMPANY_NAME, type Role } from "@/lib/constants";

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

/** The client and project pickers at the top left. Staff are on one project at a time: nothing to pick from. */
export const canPickScope = (v: Viewer) => v.role !== "staff";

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

/** Status and subtasks of a task: whoever plans the project, and the task's assignee (who adds subtasks for themselves only). */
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
export type NavGroup = { label: string | null; items: NavItem[] };

/**
 * The navigation each role gets, in order and in groups. Home is role-specific (app/(app)/home). For whoever has the
 * pickers, the first group follows them and the second is always the whole company; all clients are in the client picker.
 */
export function navGroups(v: Viewer): NavGroup[] {
  const staff = v.role === "staff";
  const books = isHrOrAdmin(v);
  const only = (show: boolean, item: NavItem) => (show ? [item] : []);
  return [
    {
      label: null,
      items: [
        { href: "/home", label: "Home" },
        // HR and admins are never booked on projects, so no task is ever theirs.
        ...only(!books, { href: "/my-tasks", label: "My tasks" }),
        ...only(!staff, { href: "/plan", label: "Weekly schedule" }),
        ...only(!staff && !books, { href: "/requests", label: "Requests" }),
        ...only(!staff, { href: "/projects", label: "Projects" }),
        ...only(canSeeReports(v), { href: "/reports", label: "Reports" }),
      ],
    },
    ...(staff ? [{ label: "Clients", items: [{ href: "/organizations", label: "Clients" }, { href: "/projects", label: "Projects" }] }] : []),
    {
      label: staff ? "People" : `All of ${COMPANY_NAME}`,
      items: [
        { href: "/people", label: "People" },
        ...only(canSearchSkills(v), { href: "/find", label: "Find people" }),
        { href: "/org-chart", label: "Org chart" },
        ...only(canAdminister(v), { href: "/admin", label: "Admin" }),
      ],
    },
    ...(staff ? [{ label: "You", items: [{ href: `/reports/people/${v.userId}`, label: "My record" }] }] : []),
  ];
}

export const navFor = (v: Viewer): NavItem[] => navGroups(v).flatMap((group) => group.items);
