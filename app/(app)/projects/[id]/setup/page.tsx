import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DeliverablesStep, SowStepSection, TasksStep, TeamStep } from "@/components/setup/steps";
import { StepButtons, Stepper, STEPS, type Step } from "@/components/setup/stepper";
import { PageHeader } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { aiOn } from "@/lib/ai/engine";
import { today } from "@/lib/dates";
import { deliverablesOf } from "@/lib/dal/delivery";
import { currentSowText } from "@/lib/dal/planning";
import { currentSow, loadProject, projectTeam } from "@/lib/dal/projects";
import { canManageClients, canPlanProject } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Plan a project" };

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Planning a project in four steps, from the statement of work to who does which task. */
export default async function SetupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> }) {
  const [{ id }, { step }] = await Promise.all([params, searchParams]);
  const viewer = await requireViewer();
  const { project, access } = await loadProject(viewer, id).catch((error) => {
    if (error instanceof GuardError) notFound();
    throw error;
  });
  if (!canPlanProject(viewer, access) || project.status === "closed") notFound();

  const day = today();
  const [text, doc, deliverables, teamMap] = await Promise.all([currentSowText(id), currentSow(id), deliverablesOf([id]), projectTeam([id])]);
  const team = (teamMap.get(id) ?? []).filter((m) => m.endDate === null || m.endDate >= day);
  const size = new Set(team.map((m) => m.userId)).size;
  const open = deliverables.filter((d) => d.state === "open");
  const bare = open.filter((d) => d.tasks.length === 0).length;
  const tasks = deliverables.reduce((n, d) => n + d.tasks.length, 0);
  const state = {
    sow: { done: Boolean(doc), fact: text ? "Added" : doc ? "No text to read" : "Not added yet" },
    deliverables: { done: deliverables.length > 0, fact: deliverables.length ? count(deliverables.length, "deliverable") : "None yet" },
    team: { done: size > 0, fact: size ? count(size, "person", "people") : "Nobody yet" },
    tasks: { done: tasks > 0 && bare === 0, fact: tasks === 0 ? "None yet" : bare ? `${count(tasks, "task")}, ${bare} without` : count(tasks, "task") },
  };
  // No step asked for: the first one that isn't done.
  const current = STEPS.find((s) => s === step) ?? (STEPS.find((s) => !state[s].done) as Step | undefined) ?? "tasks";
  if (step !== current) redirect(`/projects/${id}/setup?step=${current}`);

  const shared = { viewer, project, ai: aiOn(), day, team, sow: text };
  return (
    <>
      <PageHeader
        crumbs={[
          { href: `/organizations/${project.organizationId}`, label: project.organizationName },
          { href: `/projects/${id}`, label: project.name },
        ]}
        title={`Plan ${project.name}`}
        subtitle="From the statement of work to who does what. Do a bit at a time: nothing is added until you say so."
        actions={
          <Link className="btn" href={`/projects/${id}`}>
            Open the project
          </Link>
        }
      />
      <Stepper projectId={id} current={current} state={state} />
      {current === "sow" ? <SowStepSection projectId={id} text={text} doc={doc} canEdit={canManageClients(viewer)} /> : null}
      {current === "deliverables" ? <DeliverablesStep {...shared} deliverables={deliverables} /> : null}
      {current === "team" ? <TeamStep {...shared} hasPlan={Boolean(text) || open.length > 0} /> : null}
      {current === "tasks" ? <TasksStep {...shared} deliverables={open} /> : null}
      <StepButtons projectId={id} current={current} />
    </>
  );
}
