import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { DELIVERABLE_STATES, PROJECT_STATUSES, REQUEST_STATUSES, ROLES, SKILL_LEVELS, TASK_STATUSES } from "../lib/constants";

// The whole data model. Applied locally with `npm run db:push`; deploys apply additions before the switch and
// removals after it by themselves (scripts/deploy/schema.ts). Renames stop a deploy: see docs/DEPLOY.md.
//
// Organization (a client) → Project (one manager, a team, one SOW) → Deliverables (the SOW checklist) → Tasks → Subtasks.
// People are booked on projects through assignments (dates), never by hours: staff on one project at a time,
// managers on at most two (lib/capacity.ts).

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => tstz("created_at").notNull().defaultNow();
const updatedAt = () =>
  tstz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
/** A calendar day as YYYY-MM-DD: due dates and booking ranges have no time of day. */
const day = (name: string) => date(name, { mode: "string" });

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

export const roleEnum = pgEnum("role", ROLES);
export const skillLevelEnum = pgEnum("skill_level", SKILL_LEVELS);
export const projectStatusEnum = pgEnum("project_status", PROJECT_STATUSES);
export const requestStatusEnum = pgEnum("request_status", REQUEST_STATUSES);
export const taskStatusEnum = pgEnum("task_status", TASK_STATUSES);
export const deliverableStateEnum = pgEnum("deliverable_state", DELIVERABLE_STATES);

// --- People and sign-in (Better Auth's core fields, plus ours) ----------------------------------------------
// Property names must match Better Auth's field names (emailVerified, expiresAt, userId, …).

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: roleEnum("role").notNull().default("staff"),
    title: text("title"),
    department: text("department"),
    location: text("location"),
    phone: text("phone"),
    /** Who this person reports to inside Blue Peak (set by an admin); separate from the projects they are on. */
    reportsToId: text("reports_to_id"),
    /** A person who left keeps their history but can no longer sign in or be booked. */
    active: boolean("active").notNull().default(true),
    /** When an admin last emailed them an invite, and when they first signed in (lib/invite.ts, lib/auth.ts). */
    invitedAt: tstz("invited_at"),
    joinedAt: tstz("joined_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("users_reports_to_idx").on(t.reportsToId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: tstz("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: tstz("access_token_expires_at"),
    refreshTokenExpiresAt: tstz("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: tstz("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: id(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// --- Skills -----------------------------------------------------------------------------------------------

/** The catalogue an admin keeps, so "JavaScript" and "Javascript" never become two skills. */
export const skills = pgTable(
  "skills",
  {
    id: id(),
    name: text("name").notNull(),
    category: text("category"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("skills_name_lower_idx").on(sql`lower(${t.name})`)],
);

export const userSkills = pgTable(
  "user_skills",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    skillId: text("skill_id")
      .notNull()
      .references(() => skills.id, { onDelete: "cascade" }),
    level: skillLevelEnum("level").notNull().default("intermediate"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.skillId] }), index("user_skills_skill_idx").on(t.skillId)],
);

// --- Clients, projects and bookings ----------------------------------------------------------------------

/** A client company, e.g. Telmid. Created by HR or an admin. Clients never sign in. */
export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  industry: text("industry"),
  contactName: text("contact_name"),
  contactEmail: text("contact_email"),
  notes: text("notes"),
  createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** One team's engagement with an organization: one manager, the staff booked on it, one SOW. */
export const projects = pgTable(
  "projects",
  {
    id: id(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    description: text("description"),
    managerId: text("manager_id").references(() => users.id, { onDelete: "set null" }),
    status: projectStatusEnum("status").notNull().default("active"),
    startDate: day("start_date").notNull(),
    /** Null while open-ended. */
    endDate: day("end_date"),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("projects_org_idx").on(t.organizationId), index("projects_manager_idx").on(t.managerId)],
);

/** The statement of work: the uploaded contract. The newest row is the current one; older ones are kept. */
export const sowDocuments = pgTable(
  "sow_documents",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    /** What it says, read from the file or pasted, so AI can read it and people can check it. Null until it is read. */
    text: text("text"),
    uploadedById: text("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("sow_documents_project_idx").on(t.projectId)],
);

/**
 * What AI suggested for a project and nobody has added or skipped yet, so a plan can be made a bit at a time. One per
 * project, kind and target (a deliverable or task, "" for the whole project). lib/ai/plan.ts has the shapes.
 */
export const aiDrafts = pgTable(
  "ai_drafts",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    targetId: text("target_id").notNull().default(""),
    payload: jsonb("payload").notNull(),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("ai_drafts_target_idx").on(t.projectId, t.kind, t.targetId)],
);

/** A person booked on a project from one day to another (end null: until the project ends). */
export const assignments = pgTable(
  "assignments",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    startDate: day("start_date").notNull(),
    endDate: day("end_date"),
    requestId: text("request_id"),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("assignments_user_idx").on(t.userId), index("assignments_project_idx").on(t.projectId)],
);

/** A manager asking for a person on their project; HR approves (which books them) or declines. */
export const staffingRequests = pgTable(
  "staffing_requests",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    requestedById: text("requested_by_id").references(() => users.id, { onDelete: "set null" }),
    startDate: day("start_date").notNull(),
    endDate: day("end_date"),
    note: text("note"),
    status: requestStatusEnum("status").notNull().default("pending"),
    decidedById: text("decided_by_id").references(() => users.id, { onDelete: "set null" }),
    decidedAt: tstz("decided_at"),
    decisionNote: text("decision_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("staffing_requests_status_idx").on(t.status), index("staffing_requests_user_idx").on(t.userId)],
);

// --- Delivery ----------------------------------------------------------------------------------------------

/** One item on the SOW checklist, with one owner. Ticking every one is how Blue Peak gets paid. */
export const deliverables = pgTable(
  "deliverables",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    ownerId: text("owner_id").references(() => users.id, { onDelete: "set null" }),
    dueDate: day("due_date"),
    state: deliverableStateEnum("state").notNull().default("open"),
    position: integer("position").notNull().default(0),
    /** The closure snapshot: when it was ticked, and the due date it had then, so on-time never changes later. */
    doneAt: tstz("done_at"),
    doneById: text("done_by_id").references(() => users.id, { onDelete: "set null" }),
    dueAtClose: day("due_at_close"),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("deliverables_project_idx").on(t.projectId), index("deliverables_owner_idx").on(t.ownerId)],
);

/**
 * A real piece of work inside a deliverable, with an assignee, a due date and a status. One with a parent is a
 * subtask: the same thing one level down (a subtask never has subtasks), in its parent's project and deliverable.
 */
export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    deliverableId: text("deliverable_id")
      .notNull()
      .references(() => deliverables.id, { onDelete: "cascade" }),
    parentTaskId: text("parent_task_id").references((): AnyPgColumn => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    assigneeId: text("assignee_id").references(() => users.id, { onDelete: "set null" }),
    dueDate: day("due_date"),
    status: taskStatusEnum("status").notNull().default("todo"),
    blockedReason: text("blocked_reason"),
    position: integer("position").notNull().default(0),
    startedAt: tstz("started_at"),
    /** The closure snapshot (lib/delivery.ts): set when it is done, cleared when reopened. */
    closedAt: tstz("closed_at"),
    dueAtClose: day("due_at_close"),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("tasks_project_idx").on(t.projectId),
    index("tasks_deliverable_idx").on(t.deliverableId),
    index("tasks_assignee_idx").on(t.assigneeId),
    index("tasks_parent_idx").on(t.parentTaskId),
  ],
);

/**
 * The checklist subtasks replaced; nothing reads it any more. Kept for one release, so older branches working on the
 * shared staging database and a rollback still find it. Remove it once subtasks are in production.
 */
export const taskSteps = pgTable(
  "task_steps",
  {
    id: id(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    done: boolean("done").notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("task_steps_task_idx").on(t.taskId)],
);

export const comments = pgTable(
  "comments",
  {
    id: id(),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_task_idx").on(t.taskId)],
);

// --- History ------------------------------------------------------------------------------------------------

/**
 * The audit trail: one row per change, never updated or deleted (lib/dal/audit.ts). Who, what, when, before and
 * after. `projectId` lets a project page show everything that happened inside it.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    at: createdAt(),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    projectId: text("project_id"),
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    /** Required for a due-date change: why the date moved. */
    reason: text("reason"),
    before: jsonb("before"),
    after: jsonb("after"),
  },
  (t) => [
    index("audit_entity_idx").on(t.entityType, t.entityId),
    index("audit_project_idx").on(t.projectId),
    index("audit_at_idx").on(t.at),
  ],
);
