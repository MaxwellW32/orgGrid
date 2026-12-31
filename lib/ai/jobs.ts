import "server-only";
import { z } from "zod";
import { db } from "@/db";
import { GuardError } from "@/lib/action-result";
import { AiError, askAi } from "@/lib/ai/ask";
import {
  deliverablesQuestion,
  descriptionQuestion,
  projectQuestion,
  refs,
  subtasksQuestion,
  tasksQuestion,
  teamQuestion,
  toDeliverables,
  toDescription,
  toProject,
  toSubtasks,
  toTasks,
  toTeam,
  type PersonFacts,
} from "@/lib/ai/plan";
import { capacityCheck } from "@/lib/capacity";
import { LIMITS, SKILL_LEVEL_LABEL } from "@/lib/constants";
import { today, type Day } from "@/lib/dates";
import { deliverablesOf, getDeliverable, getTask, subtasksOf } from "@/lib/dal/delivery";
import { runningProjectsHealth } from "@/lib/dal/health";
import { listPeople, type PersonRow } from "@/lib/dal/people";
import { currentSowText, draftsOf, pendingRequestsFor, putDraft } from "@/lib/dal/planning";
import { getOrganization, loadProject, projectTeam } from "@/lib/dal/projects";
import { HEALTH_LABEL } from "@/lib/health";
import { canManageClients, canPlanProject, canWorkOnTask, type Viewer } from "@/lib/permissions";

// Each thing AI can be asked while planning: check who is asking, gather the facts, ask, keep the suggestions. Nothing here
// adds to the plan; that is actions/planning.ts, after a person has looked. Asked through /api/ai, not a server action,
// so the rest of the page keeps working during the wait.

const id = z.string().min(1).max(64);
const ask = z.string().max(500).default("");

const jobs = {
  project: z.object({ organizationId: id, sow: z.string().trim().min(40, "Add the statement of work first.").max(LIMITS.sowText, "That is too long to read at once. Paste the main part of it.") }),
  deliverables: z.object({ projectId: id, ask }),
  team: z.object({ projectId: id, ask }),
  tasks: z.object({ deliverableId: id, projectId: id, ask }),
  subtasks: z.object({ taskId: id }),
  /** For a new task, a new subtask, or one that exists: one of the three ids. */
  description: z.object({
    deliverableId: id.optional(),
    parentTaskId: id.optional(),
    taskId: id.optional(),
    title: z.string().trim().min(1, "Name it first, so AI knows what to write about.").max(LIMITS.title, "That name is too long."),
    notes: z.string().max(LIMITS.text, "That is too long to read at once.").default(""),
  }),
};
export type JobName = keyof typeof jobs;
export const isJob = (name: unknown): name is JobName => typeof name === "string" && Object.hasOwn(jobs, name);

export async function runJob(viewer: Viewer, name: JobName, input: unknown) {
  const read = <K extends JobName>(job: K): z.infer<(typeof jobs)[K]> => {
    const parsed = jobs[job].safeParse(input);
    if (!parsed.success) throw new AiError(parsed.error.issues[0]?.message ?? "That didn't look right. Try again.");
    return parsed.data as z.infer<(typeof jobs)[K]>;
  };
  switch (name) {
    case "project":
      return suggestProject(viewer, read("project"));
    case "deliverables":
      return suggestDeliverables(viewer, read("deliverables"));
    case "team":
      return suggestTeam(viewer, read("team"));
    case "tasks":
      return suggestTasks(viewer, read("tasks"));
    case "subtasks":
      return suggestSubtasks(viewer, read("subtasks"));
    case "description":
      return writeDescription(viewer, read("description"));
  }
}

const skillsText = (p: PersonRow) => (p.skills.length ? p.skills.map((s) => `${s.name} (${SKILL_LEVEL_LABEL[s.level].toLowerCase()})`).join(", ") : "no skills listed");
const aboutPerson = (p: PersonRow): PersonFacts => ({ id: p.id, name: p.name, facts: `${p.title ?? "No title"}. Skills: ${skillsText(p)}.` });

async function suggestProject(viewer: Viewer, input: { organizationId: string; sow: string }) {
  if (!canManageClients(viewer)) throw new GuardError("forbidden");
  const [org, managers, running] = await Promise.all([getOrganization(input.organizationId), listPeople({ role: "manager" }), runningProjectsHealth()]);
  const people = refs(
    managers.map((m) => {
      const theirs = running.filter((p) => p.managerId === m.id);
      const leads = theirs.map((p) => `${p.name} for ${p.organizationName}${p.endDate ? `, ends ${p.endDate}` : ""}, ${HEALTH_LABEL[p.health.health].toLowerCase()}`);
      return { id: m.id, name: m.name, facts: `Skills: ${skillsText(m)}. Leads ${theirs.length} of at most 2 projects${leads.length ? `: ${leads.join("; ")}` : ""}.` };
    }),
  );
  const answer = await askAi({ name: "project", ...projectQuestion({ client: `${org.name}${org.industry ? ` (${org.industry})` : ""}`, today: today(), sow: input.sow, managers: people }) });
  return toProject(answer, people);
}

/** The project with everything the planning questions share, for someone who may plan it. */
async function planning(viewer: Viewer, projectId: string) {
  const { project, access } = await loadProject(viewer, projectId);
  if (!canPlanProject(viewer, access)) throw new GuardError("forbidden");
  const [deliverables, sow, team] = await Promise.all([deliverablesOf([projectId]), currentSowText(projectId), projectTeam([projectId])]);
  const day = today();
  return {
    project,
    deliverables,
    sow,
    day,
    /** On it now or later: who work can go to. */
    team: (team.get(projectId) ?? []).filter((m) => m.endDate === null || m.endDate >= day),
    facts: { name: project.name, client: project.organizationName, start: project.startDate, end: project.endDate, today: day },
    range: { start: later(project.startDate, day), end: project.endDate },
  };
}

const later = (a: Day, b: Day) => (a > b ? a : b);

async function suggestDeliverables(viewer: Viewer, input: { projectId: string; ask: string }) {
  const p = await planning(viewer, input.projectId);
  if (!p.sow) throw new AiError("Add the statement of work first, so there is something to break down.");
  // What is still waiting counts as covered, so asking again adds to it.
  const waiting = (await draftsOf(input.projectId, "deliverables")).get("")?.items ?? [];
  const have = [...p.deliverables, ...waiting].map((d) => d.title);
  const answer = await askAi({ name: "deliverables", effort: "medium", ...deliverablesQuestion({ project: p.facts, sow: p.sow, have, ask: input.ask }) });
  const draft = { items: [...waiting, ...toDeliverables(answer, p.range, have)] };
  await putDraft(db, { projectId: input.projectId, kind: "deliverables", draft, userId: viewer.userId });
  return draft;
}

async function suggestTeam(viewer: Viewer, input: { projectId: string; ask: string }) {
  const p = await planning(viewer, input.projectId);
  if (!p.sow && p.deliverables.length === 0) throw new AiError("Add the statement of work or some deliverables first, so there is something to match people to.");
  const [staff, asked] = await Promise.all([listPeople({ role: "staff" }), pendingRequestsFor(input.projectId)]);
  const on = new Set(p.team.map((m) => m.userId));
  const open = p.deliverables.filter((d) => d.state === "open");
  const free = refs(staff.filter((s) => !on.has(s.id) && !asked.includes(s.id) && capacityCheck(s.role, s.bookings, { projectId: input.projectId, start: p.range.start, end: p.range.end }).ok).map(aboutPerson));
  const already = staff.filter((s) => on.has(s.id) || asked.includes(s.id)).map((s) => `${s.name}. ${aboutPerson(s).facts}`);
  const answer = await askAi({ name: "team", ...teamQuestion({ project: p.facts, deliverables: open, sow: p.sow ?? "", team: already, free, ask: input.ask }) });
  const draft = toTeam(answer, free, open);
  await putDraft(db, { projectId: input.projectId, kind: "team", draft, userId: viewer.userId });
  return draft;
}

async function suggestTasks(viewer: Viewer, input: { projectId: string; deliverableId: string; ask: string }) {
  const p = await planning(viewer, input.projectId);
  const deliverable = p.deliverables.find((d) => d.id === input.deliverableId);
  if (!deliverable) throw new GuardError("not_found");
  const ids = new Set([...p.team.map((m) => m.userId), ...(p.project.managerId ? [p.project.managerId] : [])]);
  const people = refs((await listPeople()).filter((s) => ids.has(s.id)).map((s) => (s.id === p.project.managerId ? { id: s.id, name: s.name, facts: "The project's manager." } : aboutPerson(s))));
  const have = deliverable.tasks.map((t) => t.title);
  const answer = await askAi({
    name: "tasks",
    ...tasksQuestion({
      project: p.facts,
      deliverable: { title: deliverable.title, description: deliverable.description, due: deliverable.dueDate },
      have,
      others: p.deliverables.filter((d) => d.id !== deliverable.id).map((d) => d.title),
      people,
      sow: p.sow ?? "",
      ask: input.ask,
    }),
  });
  const draft = toTasks(answer, people, { start: p.range.start, end: deliverable.dueDate ?? p.range.end }, have);
  await putDraft(db, { projectId: input.projectId, kind: "tasks", targetId: deliverable.id, draft, userId: viewer.userId });
  return draft;
}

async function suggestSubtasks(viewer: Viewer, input: { taskId: string }) {
  const task = await getTask(input.taskId);
  const { project, access } = await loadProject(viewer, task.projectId);
  if (!canWorkOnTask(viewer, access, task)) throw new GuardError("forbidden");
  if (task.parentTaskId) throw new GuardError("conflict", "A subtask can't have subtasks of its own.");
  const day = today();
  const have = (await subtasksOf(task.id)).map((s) => s.title);
  const answer = await askAi({
    name: "subtasks",
    ...subtasksQuestion({
      project: { name: project.name, client: project.organizationName, start: project.startDate, end: project.endDate, today: day },
      deliverable: task.deliverableTitle,
      task: { title: task.title, description: task.description, due: task.dueDate },
      have,
    }),
  });
  return { items: toSubtasks(answer, { start: day, end: task.dueDate ?? project.endDate }, have) };
}

/** Whoever may save the description may have it written: planners, and for a subtask also whoever is doing the task. */
async function writeDescription(viewer: Viewer, input: z.infer<typeof jobs.description>) {
  const task = input.taskId ? await getTask(input.taskId) : null;
  const parentId = task ? task.parentTaskId : (input.parentTaskId ?? null);
  const parent = parentId ? await getTask(parentId) : null;
  const deliverableId = task?.deliverableId ?? parent?.deliverableId ?? input.deliverableId;
  if (!deliverableId) throw new GuardError("not_found");
  const deliverable = await getDeliverable(deliverableId);
  const { project, access } = await loadProject(viewer, deliverable.projectId);
  if (!(canPlanProject(viewer, access) || (!task && parent && canWorkOnTask(viewer, access, parent)))) throw new GuardError("forbidden");
  const sow = await currentSowText(project.id);
  const nextTo = parent ? (deliverable.tasks.find((t) => t.id === parent.id)?.subtasks ?? []) : deliverable.tasks;
  const answer = await askAi({
    name: "description",
    ...descriptionQuestion({
      project: { name: project.name, client: project.organizationName, start: project.startDate, end: project.endDate, today: today() },
      deliverable,
      parent,
      title: input.title,
      notes: input.notes,
      others: nextTo.filter((t) => t.id !== task?.id).map((t) => t.title),
      sow: sow ?? "",
    }),
  });
  return toDescription(answer);
}
