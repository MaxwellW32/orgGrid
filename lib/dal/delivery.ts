import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { comments, deliverables, organizations, projects, tasks, users } from "@/db/schema";
import { GuardError } from "@/lib/action-result";
import type { DeliverableState, TaskStatus } from "@/lib/constants";
import { scopeWhere } from "@/lib/dal/scope-where";
import { nestSubtasks } from "@/lib/delivery";
import type { Scope } from "@/lib/scope";

export type TaskRow = {
  id: string;
  projectId: string;
  projectName: string;
  organizationName: string;
  deliverableId: string;
  deliverableTitle: string;
  /** Set on a subtask: the task it is part of. */
  parentTaskId: string | null;
  parentTitle: string | null;
  title: string;
  description: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  status: TaskStatus;
  blockedReason: string | null;
  closedAt: Date | null;
  dueAtClose: string | null;
  subtaskCount: number;
  subtasksDone: number;
  updatedAt: Date;
};

const assignee = alias(users, "assignee");
const parent = alias(tasks, "parent");

const taskSelection = {
  id: tasks.id,
  projectId: tasks.projectId,
  projectName: projects.name,
  organizationName: organizations.name,
  deliverableId: tasks.deliverableId,
  deliverableTitle: deliverables.title,
  parentTaskId: tasks.parentTaskId,
  parentTitle: parent.title,
  title: tasks.title,
  description: tasks.description,
  assigneeId: tasks.assigneeId,
  assigneeName: assignee.name,
  dueDate: tasks.dueDate,
  status: tasks.status,
  blockedReason: tasks.blockedReason,
  closedAt: tasks.closedAt,
  dueAtClose: tasks.dueAtClose,
  subtaskCount: sql<number>`(select count(*)::int from ${tasks} child where child.parent_task_id = ${tasks}.id)`,
  subtasksDone: sql<number>`(select count(*)::int from ${tasks} child where child.parent_task_id = ${tasks}.id and child.status = 'done')`,
  updatedAt: tasks.updatedAt,
};

function baseTasks() {
  return db
    .select(taskSelection)
    .from(tasks)
    .innerJoin(projects, eq(projects.id, tasks.projectId))
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .innerJoin(deliverables, eq(deliverables.id, tasks.deliverableId))
    .leftJoin(parent, eq(parent.id, tasks.parentTaskId))
    .leftJoin(assignee, eq(assignee.id, tasks.assigneeId));
}

const dueOrder = [sql`${tasks.dueDate} asc nulls last`, asc(tasks.position), asc(tasks.createdAt)];

export function tasksOfProject(projectId: string): Promise<TaskRow[]> {
  return baseTasks().where(eq(tasks.projectId, projectId)).orderBy(...dueOrder);
}

export function tasksOfPerson(userId: string, opts: { includeDone?: boolean; scope?: Scope } = {}): Promise<TaskRow[]> {
  return baseTasks()
    .where(and(eq(tasks.assigneeId, userId), opts.includeDone ? undefined : ne(tasks.status, "done"), scopeWhere(opts.scope)))
    .orderBy(...dueOrder);
}

export async function getTask(taskId: string): Promise<TaskRow> {
  const [task] = await baseTasks().where(eq(tasks.id, taskId));
  if (!task) throw new GuardError("not_found");
  return task;
}

export type DeliverableRow = {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  ownerId: string | null;
  ownerName: string | null;
  dueDate: string | null;
  state: DeliverableState;
  doneAt: Date | null;
  dueAtClose: string | null;
  /** Main tasks only, so progress counts each once; subtasks sit under theirs. */
  tasks: (TaskRow & { subtasks: TaskRow[] })[];
};

const owner = alias(users, "owner");

export async function deliverablesOf(projectIds: string[], opts: { openOnly?: boolean } = {}): Promise<DeliverableRow[]> {
  if (projectIds.length === 0) return [];
  const rows = await db
    .select({
      id: deliverables.id,
      projectId: deliverables.projectId,
      title: deliverables.title,
      description: deliverables.description,
      ownerId: deliverables.ownerId,
      ownerName: owner.name,
      dueDate: deliverables.dueDate,
      state: deliverables.state,
      doneAt: deliverables.doneAt,
      dueAtClose: deliverables.dueAtClose,
    })
    .from(deliverables)
    .leftJoin(owner, eq(owner.id, deliverables.ownerId))
    .where(and(inArray(deliverables.projectId, projectIds), opts.openOnly ? eq(deliverables.state, "open") : undefined))
    .orderBy(sql`${deliverables.state} = 'done'`, sql`${deliverables.dueDate} asc nulls last`, asc(deliverables.position), asc(deliverables.createdAt));
  const ids = rows.map((r) => r.id);
  const taskRows = ids.length ? await baseTasks().where(inArray(tasks.deliverableId, ids)).orderBy(...dueOrder) : [];
  return rows.map((row) => ({ ...row, tasks: nestSubtasks(taskRows.filter((t) => t.deliverableId === row.id)) }));
}

export async function getDeliverable(id: string) {
  const [row] = await deliverablesOf_byId(id);
  if (!row) throw new GuardError("not_found");
  return row;
}

async function deliverablesOf_byId(id: string) {
  const [d] = await db.select({ projectId: deliverables.projectId }).from(deliverables).where(eq(deliverables.id, id));
  if (!d) return [];
  return (await deliverablesOf([d.projectId])).filter((row) => row.id === id);
}

export function subtasksOf(taskId: string): Promise<TaskRow[]> {
  return baseTasks().where(eq(tasks.parentTaskId, taskId)).orderBy(...dueOrder);
}

export async function commentsOf(taskId: string) {
  return db
    .select({ id: comments.id, body: comments.body, createdAt: comments.createdAt, authorName: users.name, authorId: comments.authorId })
    .from(comments)
    .leftJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.taskId, taskId))
    .orderBy(desc(comments.createdAt));
}
