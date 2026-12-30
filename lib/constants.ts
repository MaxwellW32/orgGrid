export const APP_NAME = "PlanHR"; // the product; the company below is who it was built for
export const COMPANY_NAME = "Bluepeak"; // one word, one capital letter (brand guidelines)

export const ROLES = ["staff", "manager", "hr", "admin"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = { staff: "Staff", manager: "Manager", hr: "HR", admin: "Admin" };

export const SKILL_LEVELS = ["beginner", "intermediate", "expert"] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];
export const SKILL_LEVEL_LABEL: Record<SkillLevel, string> = { beginner: "Beginner", intermediate: "Intermediate", expert: "Expert" };

export const PROJECT_STATUSES = ["planned", "active", "closed"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = { planned: "Planned", active: "In progress", closed: "Completed" };

export const REQUEST_STATUSES = ["pending", "approved", "declined", "withdrawn"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  pending: "Waiting for HR",
  approved: "Approved",
  declined: "Declined",
  withdrawn: "Withdrawn",
};

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
};

export const DELIVERABLE_STATES = ["open", "done"] as const;
export type DeliverableState = (typeof DELIVERABLE_STATES)[number];

/** How many projects one person may be on at the same time (client intake call, 2026-12-21). */
export const PROJECT_LIMIT: Record<Role, number> = { staff: 1, manager: 2, hr: 0, admin: 0 };

export const LIMITS = {
  name: 120,
  title: 200,
  text: 5000,
  comment: 4000,
  sowBytes: 10 * 1024 * 1024,
  /** About 60 pages. */
  sowText: 200_000,
} as const;
