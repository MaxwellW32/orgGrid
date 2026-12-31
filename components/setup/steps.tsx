import Link from "next/link";
import { DeliverableList } from "@/components/deliverable-list";
import { SuggestDeliverables } from "@/components/setup/deliverables-step";
import { SowStep } from "@/components/setup/sow-step";
import { PlanTasks } from "@/components/setup/tasks-step";
import { SuggestTeam } from "@/components/setup/team-step";
import { NewDeliverableForm } from "@/components/task-forms";
import { Empty, Section } from "@/components/ui";
import { capacityCheck } from "@/lib/capacity";
import { SKILL_LEVEL_LABEL } from "@/lib/constants";
import { formatDay, type Day } from "@/lib/dates";
import type { DeliverableRow } from "@/lib/dal/delivery";
import { listPeople } from "@/lib/dal/people";
import { draftsOf, PASTED_SOW, pendingRequestsFor } from "@/lib/dal/planning";
import type { currentSow, ProjectRow, TeamMember } from "@/lib/dal/projects";
import { canStaff, type Viewer } from "@/lib/permissions";

// The four steps of planning a project (app/(app)/projects/[id]/setup). Each shows what is there and works by hand; AI's
// suggestions come on top when it is switched on (lib/ai/engine.ts).

type Shared = { viewer: Viewer; project: ProjectRow; ai: boolean; day: Day; team: TeamMember[]; sow: string | null };

/** Who work can go to: the manager, and everyone on the project now or later. */
function onProject(project: ProjectRow, team: TeamMember[]) {
  return [
    ...(project.managerId && project.managerName ? [{ id: project.managerId, name: `${project.managerName} (manager)` }] : []),
    ...new Map(team.map((m) => [m.userId, { id: m.userId, name: m.name }])).values(),
  ];
}

export function SowStepSection({ projectId, text, doc, canEdit }: { projectId: string; text: string | null; doc: Awaited<ReturnType<typeof currentSow>>; canEdit: boolean }) {
  const file = doc && doc.fileName !== PASTED_SOW ? doc.fileName : null;
  return (
    <Section
      title="Statement of work"
      actions={
        doc ? (
          <a className="btn btn-sm" href={`/api/sow/${doc.id}`}>
            Download
          </a>
        ) : null
      }
    >
      {doc && !text ? <p className="border-b border-line bg-warn-soft px-4 py-3 text-sm font-semibold text-warn">No text could be read from {doc.fileName}. {canEdit ? "Paste it below so AI can use it." : "Ask HR to paste its text here."}</p> : null}
      {canEdit ? (
        <SowStep key={doc?.id ?? "new"} projectId={projectId} text={text ?? ""} fileName={file} />
      ) : text ? (
        <div className="max-h-[60vh] overflow-y-auto p-4 whitespace-pre-wrap">{text}</div>
      ) : doc ? null : (
        <Empty>HR adds the statement of work. You can plan the project by hand until then.</Empty>
      )}
    </Section>
  );
}

export async function DeliverablesStep({ project, ai, day, team, sow, deliverables }: Shared & { deliverables: DeliverableRow[] }) {
  const people = onProject(project, team);
  const waiting = ai && sow ? (await draftsOf(project.id, "deliverables")).get("") : undefined;
  return (
    <>
      <Section title={deliverables.length ? `Deliverables (${deliverables.length})` : "Deliverables"} actions={<NewDeliverableForm projectId={project.id} people={people} />}>
        {deliverables.length ? <DeliverableList deliverables={deliverables} today={day} people={people} canMove={() => true} /> : <Empty>None yet. {ai && sow ? "Start from the suggestions below, or add your own." : "Add one for each item in the contract."}</Empty>}
      </Section>
      {ai && sow ? (
        <SuggestDeliverables projectId={project.id} sow={sow} initial={waiting ?? { items: [] }} have={deliverables.length} />
      ) : ai ? (
        <p className="card card-pad mb-6 text-sm">
          To get suggestions, <Link className="link" href={`/projects/${project.id}/setup?step=sow`}>add the text of the statement of work</Link> first.
        </p>
      ) : null}
    </>
  );
}

export async function TeamStep({ viewer, project, ai, day, team, hasPlan }: Shared & { hasPlan: boolean }) {
  const from = day > project.startDate ? day : project.startDate;
  const [drafts, staff, asked] = await Promise.all([draftsOf(project.id, "team"), listPeople({ role: "staff" }), pendingRequestsFor(project.id)]);
  const on = new Set([...team.map((m) => m.userId), ...asked]);
  const draft = drafts.get("");
  const pending = staff.filter((p) => asked.includes(p.id));
  const books = canStaff(viewer);
  return (
    <>
      <Section
        title={team.length ? `On the project (${team.length})` : "On the project"}
        actions={
          <Link className="btn btn-sm" href={`/find?project=${project.id}`}>
            Find someone yourself
          </Link>
        }
      >
        {team.length + pending.length === 0 ? (
          <Empty>Nobody yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {team.map((m) => (
              <Row key={m.assignmentId} id={m.userId} name={m.name} title={m.title} fact={m.startDate > day ? `Starts ${formatDay(m.startDate)}` : m.endDate ? `Until ${formatDay(m.endDate)}` : "Until the project ends"} />
            ))}
            {pending.map((p) => (
              <Row key={p.id} id={p.id} name={p.name} title={p.title} fact={<span className="badge badge-warn">Waiting for HR</span>} />
            ))}
          </ul>
        )}
      </Section>
      {ai && hasPlan ? (
        <SuggestTeam
          projectId={project.id}
          mode={books ? "book" : "request"}
          from={from}
          initial={draft ?? { items: [], gaps: [] }}
          people={staff
            .filter((p) => !on.has(p.id))
            .map((p) => ({ id: p.id, name: p.name, title: p.title, skills: p.skills.map((s) => `${s.name} (${SKILL_LEVEL_LABEL[s.level].toLowerCase()})`), free: capacityCheck(p.role, p.bookings, { projectId: project.id, start: from, end: project.endDate }).ok }))}
        />
      ) : ai ? (
        <p className="card card-pad mb-6 text-sm">Add the statement of work or some deliverables first, so there is something to match people to.</p>
      ) : null}
    </>
  );
}

function Row({ id, name, title, fact }: { id: string; name: string; title: string | null; fact: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="min-w-0">
        <Link className="link" href={`/people/${id}`}>
          {name}
        </Link>
        <span className="block text-sm text-muted">{title}</span>
      </span>
      <span className="shrink-0 text-right text-sm text-muted">{fact}</span>
    </li>
  );
}

export async function TasksStep({ project, ai, team, deliverables }: Shared & { deliverables: DeliverableRow[] }) {
  if (deliverables.length === 0) {
    return (
      <p className="card card-pad mb-6">
        Tasks go under deliverables, and none are open. <Link className="link" href={`/projects/${project.id}/setup?step=deliverables`}>Add deliverables first</Link>.
      </p>
    );
  }
  const drafts = await draftsOf(project.id, "tasks");
  return (
    <PlanTasks
      projectId={project.id}
      ai={ai}
      people={onProject(project, team)}
      deliverables={deliverables.map((d) => ({
        id: d.id,
        title: d.title,
        dueDate: d.dueDate,
        ownerId: d.ownerId,
        ownerName: d.ownerName,
        tasks: d.tasks.map((t) => ({ id: t.id, title: t.title, description: t.description, assigneeName: t.assigneeName, dueDate: t.dueDate })),
        draft: ai ? (drafts.get(d.id) ?? null) : null,
      }))}
    />
  );
}
