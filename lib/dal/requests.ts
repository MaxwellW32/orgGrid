import "server-only";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { organizations, projects, staffingRequests, users } from "@/db/schema";
import type { RequestStatus } from "@/lib/constants";
import { scopeWhere } from "@/lib/dal/scope-where";
import type { Viewer } from "@/lib/permissions";
import type { Scope } from "@/lib/scope";

export type RequestRow = {
  id: string;
  status: RequestStatus;
  projectId: string;
  projectName: string;
  organizationName: string;
  userId: string;
  personName: string;
  personTitle: string | null;
  requestedById: string | null;
  requestedByName: string | null;
  startDate: string;
  endDate: string | null;
  note: string | null;
  decidedByName: string | null;
  decidedAt: Date | null;
  decisionNote: string | null;
  createdAt: Date;
};

const person = alias(users, "person");
const requester = alias(users, "requester");
const decider = alias(users, "decider");

/** HR and admins see every request; a manager sees the ones they made. */
export async function listRequests(viewer: Viewer, statuses: RequestStatus[], scope?: Scope): Promise<RequestRow[]> {
  const parts: SQL[] = [inArray(staffingRequests.status, statuses)];
  if (viewer.role !== "hr" && viewer.role !== "admin") parts.push(eq(staffingRequests.requestedById, viewer.userId));
  return db
    .select({
      id: staffingRequests.id,
      status: staffingRequests.status,
      projectId: projects.id,
      projectName: projects.name,
      organizationName: organizations.name,
      userId: person.id,
      personName: person.name,
      personTitle: person.title,
      requestedById: staffingRequests.requestedById,
      requestedByName: requester.name,
      startDate: staffingRequests.startDate,
      endDate: staffingRequests.endDate,
      note: staffingRequests.note,
      decidedByName: decider.name,
      decidedAt: staffingRequests.decidedAt,
      decisionNote: staffingRequests.decisionNote,
      createdAt: staffingRequests.createdAt,
    })
    .from(staffingRequests)
    .innerJoin(projects, eq(projects.id, staffingRequests.projectId))
    .innerJoin(organizations, eq(organizations.id, projects.organizationId))
    .innerJoin(person, eq(person.id, staffingRequests.userId))
    .leftJoin(requester, eq(requester.id, staffingRequests.requestedById))
    .leftJoin(decider, eq(decider.id, staffingRequests.decidedById))
    .where(and(...parts, scopeWhere(scope)))
    .orderBy(desc(staffingRequests.createdAt))
    .limit(200);
}

