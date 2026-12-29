"use client";

import { createOrganization, createProject, updateOrganization, updateProject, uploadSow } from "@/actions/organizations";
import { createPerson, createSkill, deleteSkill, removeSkill, renameSkill, setPersonActive, setSkill, updatePerson } from "@/actions/people";
import { ActionForm, Choices, Field, FORM_GRID, FormButtons, SubmitButton } from "@/components/action-form";
import { Dialog } from "@/components/dialog";
import { PROJECT_STATUS_LABEL, PROJECT_STATUSES, ROLE_LABEL, ROLES, SKILL_LEVEL_LABEL, SKILL_LEVELS, type ProjectStatus, type Role, type SkillLevel } from "@/lib/constants";

type Option = { id: string; name: string };

const labelled = <T extends string>(values: readonly T[], labels: Record<T, string>): Option[] => values.map((v) => ({ id: v, name: labels[v] }));

// --- Clients (organizations) and projects (HR, admin) ----------------------------------------------------------

type OrgValues = { id?: string; name?: string; industry?: string | null; contactName?: string | null; contactEmail?: string | null; notes?: string | null };

function OrgFields({ org }: { org?: OrgValues }) {
  return (
    <>
      <Field label="Client name" wide>
        <input className="input" name="name" defaultValue={org?.name ?? ""} required autoFocus />
      </Field>
      <Field label="Industry" wide>
        <input className="input" name="industry" defaultValue={org?.industry ?? ""} />
      </Field>
      <Field label="Contact person">
        <input className="input" name="contactName" defaultValue={org?.contactName ?? ""} />
      </Field>
      <Field label="Contact email">
        <input className="input" type="email" name="contactEmail" defaultValue={org?.contactEmail ?? ""} />
      </Field>
      <Field label="Notes" wide>
        <textarea className="input" name="notes" rows={3} defaultValue={org?.notes ?? ""} />
      </Field>
    </>
  );
}

export function NewOrganizationForm() {
  return (
    <Dialog trigger="Add client" title="Add a client" className="btn btn-primary">
      {(close) => (
        <ActionForm action={createOrganization} className={FORM_GRID} onDone={close}>
          <OrgFields />
          <FormButtons submit="Add client" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

export function EditOrganizationForm({ org }: { org: OrgValues & { id: string } }) {
  return (
    <Dialog trigger="Edit client" title="Edit client">
      {(close) => (
        <ActionForm action={updateOrganization} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="id" value={org.id} />
          <OrgFields org={org} />
          <FormButtons submit="Save" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

type ProjectValues = { id?: string; name?: string; description?: string | null; managerId?: string | null; startDate?: string; endDate?: string | null; status?: ProjectStatus };

function ProjectFields({ project, managers, defaultStart }: { project?: ProjectValues; managers: Option[]; defaultStart?: string }) {
  return (
    <>
      <Field label="Project name" wide>
        <input className="input" name="name" defaultValue={project?.name ?? ""} required autoFocus />
      </Field>
      <Field label="Manager">
        <select className="input" name="managerId" defaultValue={project?.managerId ?? ""}>
          <option value="">No manager yet</option>
          <Choices items={managers} />
        </select>
      </Field>
      <Field label="Status">
        <select className="input" name="status" defaultValue={project?.status ?? "active"}>
          <Choices items={labelled(PROJECT_STATUSES, PROJECT_STATUS_LABEL)} />
        </select>
      </Field>
      <Field label="Starts">
        <input className="input" type="date" name="startDate" defaultValue={project?.startDate ?? defaultStart ?? ""} required />
      </Field>
      <Field label="Ends (optional)">
        <input className="input" type="date" name="endDate" defaultValue={project?.endDate ?? ""} />
      </Field>
      <Field label="Description" wide>
        <textarea className="input" name="description" rows={3} defaultValue={project?.description ?? ""} />
      </Field>
    </>
  );
}

const SOW_TYPES = ".pdf,.doc,.docx,.txt,.md";

export function NewProjectForm({ organizationId, clientName, managers, defaultStart }: { organizationId: string; clientName: string; managers: Option[]; defaultStart: string }) {
  return (
    <Dialog trigger="Add project" title={`New project for ${clientName}`} className="btn btn-primary">
      {(close) => (
        <ActionForm action={createProject} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="organizationId" value={organizationId} />
          <ProjectFields managers={managers} defaultStart={defaultStart} />
          <Field label="Statement of work (optional)" hint="A PDF or document, up to 10 MB. You can add it later." wide>
            <input className="input" type="file" name="sow" accept={SOW_TYPES} />
          </Field>
          <FormButtons submit="Create project" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

export function ProjectEditForm({ project, managers }: { project: ProjectValues & { id: string }; managers: Option[] }) {
  return (
    <Dialog trigger="Edit project" title="Edit project">
      {(close) => (
        <ActionForm action={updateProject} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="id" value={project.id} />
          <ProjectFields project={project} managers={managers} />
          <FormButtons submit="Save" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

export function SowUploadForm({ projectId, hasSow }: { projectId: string; hasSow: boolean }) {
  return (
    <Dialog trigger={hasSow ? "Replace" : "Upload"} title={hasSow ? "Upload a newer version" : "Upload the statement of work"} className="btn btn-sm">
      {(close) => (
        <ActionForm action={uploadSow} className={FORM_GRID} onDone={close}>
          <input type="hidden" name="projectId" value={projectId} />
          <Field label="File" hint={`A PDF or document, up to 10 MB.${hasSow ? " The current version is kept." : ""}`} wide>
            <input className="input" type="file" name="sow" required accept={SOW_TYPES} />
          </Field>
          <FormButtons submit="Upload" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

// --- People (admin) -------------------------------------------------------------------------------------------

type PersonValues = {
  id?: string;
  name?: string;
  email?: string;
  role?: Role;
  title?: string | null;
  department?: string | null;
  location?: string | null;
  phone?: string | null;
  reportsToId?: string | null;
};

function PersonFields({ person, people }: { person?: PersonValues; people: Option[] }) {
  return (
    <>
      <Field label="Name" wide>
        <input className="input" name="name" defaultValue={person?.name ?? ""} required autoFocus />
      </Field>
      <Field label="Email" hint="They sign in with this address." wide>
        <input className="input" type="email" name="email" defaultValue={person?.email ?? ""} required />
      </Field>
      <Field label="Role">
        <select className="input" name="role" defaultValue={person?.role ?? "staff"}>
          <Choices items={labelled(ROLES, ROLE_LABEL)} />
        </select>
      </Field>
      <Field label="Reports to">
        <select className="input" name="reportsToId" defaultValue={person?.reportsToId ?? ""}>
          <option value="">Nobody</option>
          <Choices items={people.filter((p) => p.id !== person?.id)} />
        </select>
      </Field>
      <Field label="Title">
        <input className="input" name="title" defaultValue={person?.title ?? ""} />
      </Field>
      <Field label="Department">
        <input className="input" name="department" defaultValue={person?.department ?? ""} />
      </Field>
      <Field label="Location">
        <input className="input" name="location" defaultValue={person?.location ?? ""} />
      </Field>
      <Field label="Phone">
        <input className="input" name="phone" defaultValue={person?.phone ?? ""} />
      </Field>
    </>
  );
}

export function NewPersonForm({ people }: { people: Option[] }) {
  return (
    <Dialog trigger="Add person" title="Add a person" className="btn btn-primary">
      {(close) => (
        <ActionForm action={createPerson} className={FORM_GRID} onDone={close}>
          <PersonFields people={people} />
          <FormButtons submit="Add person" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

export function EditPersonForm({ person, people, active }: { person: PersonValues & { id: string }; people: Option[]; active: boolean }) {
  return (
    <Dialog trigger="Edit person" title={`Edit ${person.name}`}>
      {(close) => (
        <>
          <ActionForm action={updatePerson} className={FORM_GRID} onDone={close}>
            <input type="hidden" name="id" value={person.id} />
            <PersonFields person={person} people={people} />
            <FormButtons submit="Save" close={close} />
          </ActionForm>
          <ActionForm
            action={setPersonActive}
            className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5"
            confirm={active ? "Deactivate this person? They are signed out and can no longer sign in or be booked." : undefined}
            onDone={close}
          >
            <input type="hidden" name="id" value={person.id} />
            <input type="hidden" name="active" value={active ? "false" : "true"} />
            <span className="text-sm text-muted">{active ? "Left the company? Their history is kept." : "Back at the company?"}</span>
            <SubmitButton className={`btn btn-sm ${active ? "btn-danger" : ""}`}>{active ? "Deactivate" : "Reactivate"}</SubmitButton>
          </ActionForm>
        </>
      )}
    </Dialog>
  );
}

// --- Skills -----------------------------------------------------------------------------------------------------

export function SkillEditor({ userId, skills, catalogue, editable }: { userId: string; skills: { skillId: string; name: string; level: SkillLevel }[]; catalogue: Option[]; editable: boolean }) {
  const have = new Set(skills.map((s) => s.skillId));
  const levels = labelled(SKILL_LEVELS, SKILL_LEVEL_LABEL);
  return (
    <>
      {skills.length === 0 ? <p className="px-4 py-6 text-sm text-muted">No skills listed yet.{editable ? " Add the first one below." : ""}</p> : null}
      <ul className="divide-y divide-line">
        {skills.map((s) => (
          <li key={s.skillId} className="flex items-center justify-between gap-3 px-4 py-2">
            <span className="font-semibold">{s.name}</span>
            {editable ? (
              <span className="flex items-center gap-2">
                <ActionForm action={setSkill}>
                  <input type="hidden" name="userId" value={userId} />
                  <input type="hidden" name="skillId" value={s.skillId} />
                  <select name="level" aria-label={`${s.name} level`} className="input text-sm" defaultValue={s.level} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
                    <Choices items={levels} />
                  </select>
                </ActionForm>
                <ActionForm action={removeSkill}>
                  <input type="hidden" name="userId" value={userId} />
                  <input type="hidden" name="skillId" value={s.skillId} />
                  <SubmitButton className="btn btn-sm">
                    Remove<span className="sr-only"> {s.name}</span>
                  </SubmitButton>
                </ActionForm>
              </span>
            ) : (
              <span className="text-sm text-muted">{SKILL_LEVEL_LABEL[s.level]}</span>
            )}
          </li>
        ))}
      </ul>
      {editable ? (
        <ActionForm action={setSkill} className="flex flex-wrap items-end gap-3 border-t border-line p-4" resetOnSuccess>
          <input type="hidden" name="userId" value={userId} />
          <Field label="Add a skill">
            <select className="input" name="skillId" required defaultValue="">
              <option value="" disabled>
                Choose a skill…
              </option>
              <Choices items={catalogue.filter((c) => !have.has(c.id))} />
            </select>
          </Field>
          <Field label="Level">
            <select className="input" name="level" defaultValue="intermediate">
              <Choices items={levels} />
            </select>
          </Field>
          <SubmitButton className="btn">Add</SubmitButton>
        </ActionForm>
      ) : null}
    </>
  );
}

function SkillFields({ skill }: { skill?: { name: string; category: string | null } }) {
  return (
    <>
      <Field label="Skill">
        <input className="input" name="name" defaultValue={skill?.name ?? ""} required autoFocus />
      </Field>
      <Field label="Category">
        <input className="input" name="category" defaultValue={skill?.category ?? ""} placeholder="e.g. Languages" />
      </Field>
    </>
  );
}

export function NewSkillForm() {
  return (
    <Dialog trigger="Add skill" title="Add a skill" className="btn btn-primary">
      {(close) => (
        <ActionForm action={createSkill} className={FORM_GRID} onDone={close}>
          <SkillFields />
          <FormButtons submit="Add skill" close={close} />
        </ActionForm>
      )}
    </Dialog>
  );
}

export function EditSkillForm({ skill }: { skill: { id: string; name: string; category: string | null; people: number } }) {
  const people = `${skill.people} ${skill.people === 1 ? "person" : "people"}`;
  return (
    <Dialog trigger="Edit" label={`Edit ${skill.name}`} title={`Edit ${skill.name}`} className="btn btn-sm">
      {(close) => (
        <>
          <ActionForm action={renameSkill} className={FORM_GRID} onDone={close}>
            <input type="hidden" name="id" value={skill.id} />
            <SkillFields skill={skill} />
            <FormButtons submit="Save" close={close} />
          </ActionForm>
          <ActionForm
            action={deleteSkill}
            className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5"
            confirm={`Delete ${skill.name}? It is removed from ${people}.`}
            onDone={close}
          >
            <input type="hidden" name="id" value={skill.id} />
            <span className="text-sm text-muted">{skill.people ? `${people} listed with this skill.` : "Nobody has this skill."}</span>
            <SubmitButton className="btn btn-sm btn-danger">Delete skill</SubmitButton>
          </ActionForm>
        </>
      )}
    </Dialog>
  );
}
