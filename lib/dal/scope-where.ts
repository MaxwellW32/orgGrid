import "server-only";
import { eq, type SQL } from "drizzle-orm";
import { projects } from "@/db/schema";
import type { Scope } from "@/lib/scope";

/** The same narrowing as `inScope`, for a query that joins `projects`. */
export function scopeWhere(scope: Scope | undefined): SQL | undefined {
  if (scope?.projectId) return eq(projects.id, scope.projectId);
  return scope?.clientId ? eq(projects.organizationId, scope.clientId) : undefined;
}
