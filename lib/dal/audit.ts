import "server-only";
import { and, desc, eq, gte, inArray, lte, sql, type SQL } from "drizzle-orm";
import { db, type DbOrTx } from "@/db";
import { auditLog, users } from "@/db/schema";

// The audit trail. Every action writes one row per change inside its own transaction, so a change and its record
// commit together. Rows are never updated or deleted.

export type AuditEntity = "user" | "skill" | "organization" | "project" | "sow" | "assignment" | "request" | "deliverable" | "task";

export type AuditInput = {
  actorId: string;
  entityType: AuditEntity;
  entityId: string;
  projectId?: string | null;
  action: string;
  summary: string;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
};

export async function record(tx: DbOrTx, entry: AuditInput): Promise<void> {
  await tx.insert(auditLog).values({
    actorId: entry.actorId,
    entityType: entry.entityType,
    entityId: entry.entityId,
    projectId: entry.projectId ?? null,
    action: entry.action,
    summary: entry.summary,
    reason: entry.reason ?? null,
    before: entry.before === undefined ? null : entry.before,
    after: entry.after === undefined ? null : entry.after,
  });
}

/** The fields that differ between two snapshots, for the before → after columns. */
export function diff<T extends Record<string, unknown>>(before: T, after: Partial<T>): { before: Partial<T>; after: Partial<T> } | null {
  const b: Partial<T> = {};
  const a: Partial<T> = {};
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (after[key] === undefined) continue;
    if (JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null)) {
      b[key] = before[key];
      a[key] = after[key];
    }
  }
  return Object.keys(a).length ? { before: b, after: a } : null;
}

export type AuditRow = {
  id: string;
  at: Date;
  actorName: string | null;
  entityType: string;
  entityId: string;
  projectId: string | null;
  action: string;
  summary: string;
  reason: string | null;
  before: unknown;
  after: unknown;
};

const selection = {
  id: auditLog.id,
  at: auditLog.at,
  actorName: users.name,
  entityType: auditLog.entityType,
  entityId: auditLog.entityId,
  projectId: auditLog.projectId,
  action: auditLog.action,
  summary: auditLog.summary,
  reason: auditLog.reason,
  before: auditLog.before,
  after: auditLog.after,
};

/** Fields that hold a person's id. People read names, so the rows come back with those. */
const PEOPLE_KEYS = ["managerId", "ownerId", "assigneeId", "reportsToId"];

async function query(where: SQL | undefined, limit: number): Promise<AuditRow[]> {
  const rows = await db.select(selection).from(auditLog).leftJoin(users, eq(users.id, auditLog.actorId)).where(where).orderBy(desc(auditLog.at)).limit(limit);
  const ids = new Set<string>();
  for (const side of rows.flatMap((row) => [row.before, row.after])) {
    for (const key of PEOPLE_KEYS) {
      const value = (side as Record<string, unknown> | null)?.[key];
      if (typeof value === "string") ids.add(value);
    }
  }
  if (ids.size === 0) return rows;
  const found = await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, [...ids]));
  const names = new Map(found.map((u) => [u.id, u.name]));
  const named = (side: unknown) =>
    side && typeof side === "object" ? Object.fromEntries(Object.entries(side).map(([key, v]) => [key, PEOPLE_KEYS.includes(key) ? (names.get(String(v)) ?? v) : v])) : side;
  return rows.map((row) => ({ ...row, before: named(row.before), after: named(row.after) }));
}

export function historyOf(entityType: AuditEntity, entityId: string, limit = 100) {
  return query(and(eq(auditLog.entityType, entityType), eq(auditLog.entityId, entityId)), limit);
}

export function historyOfProject(projectId: string, limit = 200) {
  return query(eq(auditLog.projectId, projectId), limit);
}

/** The admin's global log, newest first, with optional filters. */
export function auditSearch(filters: { entityType?: string; actorId?: string; from?: string; to?: string; text?: string }, limit = 300) {
  const parts: SQL[] = [];
  if (filters.entityType) parts.push(eq(auditLog.entityType, filters.entityType));
  if (filters.actorId) parts.push(eq(auditLog.actorId, filters.actorId));
  if (filters.from) parts.push(gte(auditLog.at, new Date(`${filters.from}T00:00:00-05:00`)));
  if (filters.to) parts.push(lte(auditLog.at, new Date(`${filters.to}T23:59:59-05:00`)));
  if (filters.text) parts.push(sql`${auditLog.summary} ilike ${`%${filters.text}%`}`);
  return query(parts.length ? and(...parts) : undefined, limit);
}
