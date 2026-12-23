"use client";

import { useState } from "react";
import { createOrganization, createProject, updateOrganization, updateProject, uploadSow } from "@/actions/organizations";
import { createPerson, createSkill, deleteSkill, removeSkill, renameSkill, setPersonActive, setSkill, updatePerson } from "@/actions/people";
import { ActionForm } from "@/components/action-form";
import { PROJECT_STATUS_LABEL, PROJECT_STATUSES, ROLE_LABEL, ROLES, SKILL_LEVEL_LABEL, SKILL_LEVELS, type ProjectStatus, type Role, type SkillLevel } from "@/lib/constants";

type Option = { id: string; name: string };

function Toggle({ label, children, primary = false }: { label: string; children: (close: () => void) => React.ReactNode; primary?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className={`btn ${primary ? "btn-primary" : ""}`} onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }
  return <div className="w-full">{children(() => setOpen(false))}</div>;
}

// --- Organizations and projects (HR, admin) ------------------------------------------------------------------

type OrgValues = { id?: string; name?: string; industry?: string | null; contactName?: string | null; contactEmail?: string | null; notes?: string | null };

function OrgFields({ org }: { org?: OrgValues }) {
  return (
    <>
      <label className="min-w-56 grow">
        <span className="label">Organization name</span>
        <input className="input" name="name" defaultValue={org?.name ?? ""} required />
      </label>
      <label>
        <span className="label">Industry</span>
        <input className="input" name="industry" defaultValue={org?.industry ?? ""} />
      </label>
      <label>
        <span className="label">Client contact</span>
        <input className="input" name="contactName" defaultValue={org?.contactName ?? ""} />
      </label>
      <label>
        <span className="label">Contact email</span>
        <input className="input" type="email" name="contactEmail" defaultValue={org?.contactEmail ?? ""} />
      </label>
      <label className="basis-full">
        <span className="label">Notes</span>
        <textarea className="input" name="notes" rows={2} defaultValue={org?.notes ?? ""} />
      </label>
    </>
  );
}

export function NewOrganizationForm() {
  return (
    <Toggle label="Add organization" primary>
      {(close) => (
        <ActionForm action={createOrganization} className="card card-pad flex flex-wrap items-end gap-3" resetOnSuccess onDone={close}>
          <OrgFields />
          <button className="btn btn-primary">Add organization</button>
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
        </ActionForm>
      )}
    </Toggle>
  );
}

export function EditOrganizationForm({ org }: { org: OrgValues & { id: string } }) {
  return (
    <Toggle label="Edit details">
      {(close) => (
        <ActionForm action={updateOrganization} className="card card-pad flex flex-wrap items-end gap-3" onDone={close}>
          <input type="hidden" name="id" value={org.id} />
          <OrgFields org={org} />
          <button className="btn btn-primary">Save</button>
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
        </ActionForm>
      )}
    </Toggle>
  );
}

type ProjectValues = { id?: string; name?: string; description?: string | null; managerId?: string | null; startDate?: string; endDate?: string | null; status?: ProjectStatus };

function ProjectFields({ project, managers, defaultStart }: { project?: ProjectValues; managers: Option[]; defaultStart?: string }) {
  return (
    <>
      <label className="min-w-56 grow">
        <span className="label">Project name</span>
        <input className="input" name="name" defaultValue={project?.name ?? ""} required />
      </label>
      <label>
        <span className="label">Manager</span>
        <select className="input" name="managerId" defaultValue={project?.managerId ?? ""}>
          <option value="">No manager yet</option>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">Starts</span>
        <input className="input" type="date" name="startDate" defaultValue={project?.startDate ?? defaultStart ?? ""} required />
      </label>
      <label>
        <span className="label">Ends (optional)</span>
        <input className="input" type="date" name="endDate" defaultValue={project?.endDate ?? ""} />
      </label>
      <label>
        <span className="label">Status</span>
        <select className="input" name="status" defaultValue={project?.status ?? "active"}>
          {PROJECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {PROJECT_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="basis-full">
        <span className="label">Description</span>
        <textarea className="input" name="description" rows={2} defaultValue={project?.description ?? ""} />
      </label>
    </>
  );
}

export function NewProjectForm({ organizationId, managers, defaultStart }: { organizationId: string; managers: Option[]; defaultStart: string }) {
  return (
    <Toggle label="Add project" primary>
      {(close) => (
        <ActionForm action={createProject} className="card card-pad flex flex-wrap items-end gap-3" resetOnSuccess onDone={close}>
          <input type="hidden" name="organizationId" value={organizationId} />
          <ProjectFields managers={managers} defaultStart={defaultStart} />
          <label className="basis-full">
            <span className="label">Statement of work (PDF or document, up to 10 MB)</span>
            <input className="input" type="file" name="sow" accept=".pdf,.doc,.docx,.txt,.md" />
          </label>
          <button className="btn btn-primary">Create project</button>
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
        </ActionForm>
      )}
    </Toggle>
  );
}

export function ProjectEditForm({ project, managers }: { project: ProjectValues & { id: string }; managers: Option[] }) {
  return (
    <ActionForm action={updateProject} className="flex flex-wrap items-end gap-3 p-4">
      <input type="hidden" name="id" value={project.id} />
      <ProjectFields project={project} managers={managers} />
      <button className="btn btn-primary">Save</button>
    </ActionForm>
  );
}

export function SowUploadForm({ projectId, hasSow }: { projectId: string; hasSow: boolean }) {
  return (
    <ActionForm action={uploadSow} className="flex flex-wrap items-end gap-2 border-t border-line px-4 py-3" resetOnSuccess>
      <input type="hidden" name="projectId" value={projectId} />
      <label className="grow">
        <span className="label">{hasSow ? "Replace with a newer version" : "Upload the SOW"}</span>
        <input className="input" type="file" name="sow" required accept=".pdf,.doc,.docx,.txt,.md" />
      </label>
      <button className="btn btn-primary btn-sm">Upload</button>
    </ActionForm>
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
      <label className="min-w-48 grow">
        <span className="label">Name</span>
        <input className="input" name="name" defaultValue={person?.name ?? ""} required />
      </label>
      <label className="min-w-56 grow">
        <span className="label">Email (their sign-in)</span>
        <input className="input" type="email" name="email" defaultValue={person?.email ?? ""} required />
      </label>
      <label>
        <span className="label">Role</span>
        <select className="input" name="role" defaultValue={person?.role ?? "staff"}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">Title</span>
        <input className="input" name="title" defaultValue={person?.title ?? ""} />
      </label>
      <label>
        <span className="label">Department</span>
        <input className="input" name="department" defaultValue={person?.department ?? ""} />
      </label>
      <label>
        <span className="label">Location</span>
        <input className="input" name="location" defaultValue={person?.location ?? ""} />
      </label>
      <label>
        <span className="label">Phone</span>
        <input className="input" name="phone" defaultValue={person?.phone ?? ""} />
      </label>
      <label>
        <span className="label">Reports to</span>
        <select className="input" name="reportsToId" defaultValue={person?.reportsToId ?? ""}>
          <option value="">Nobody</option>
          {people
            .filter((p) => p.id !== person?.id)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
    </>
  );
}

export function NewPersonForm({ people }: { people: Option[] }) {
  return (
    <Toggle label="Add person" primary>
      {(close) => (
        <ActionForm action={createPerson} className="card card-pad flex flex-wrap items-end gap-3" resetOnSuccess onDone={close}>
          <PersonFields people={people} />
          <button className="btn btn-primary">Add person</button>
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
        </ActionForm>
      )}
    </Toggle>
  );
}

export function EditPersonForm({ person, people, active }: { person: PersonValues & { id: string }; people: Option[]; active: boolean }) {
  return (
    <div className="space-y-3 p-4">
      <ActionForm action={updatePerson} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={person.id} />
        <PersonFields person={person} people={people} />
        <button className="btn btn-primary">Save</button>
      </ActionForm>
      <ActionForm action={setPersonActive} confirm={active ? "Deactivate this person? They are signed out and can no longer sign in or be booked." : undefined}>
        <input type="hidden" name="id" value={person.id} />
        <input type="hidden" name="active" value={active ? "false" : "true"} />
        <button className={`btn btn-sm ${active ? "btn-danger" : ""}`}>{active ? "Deactivate (left the company)" : "Reactivate"}</button>
      </ActionForm>
    </div>
  );
}

// --- Skills -----------------------------------------------------------------------------------------------------

export function SkillEditor({ userId, skills, catalogue, editable }: { userId: string; skills: { skillId: string; name: string; level: SkillLevel }[]; catalogue: Option[]; editable: boolean }) {
  const have = new Set(skills.map((s) => s.skillId));
  return (
    <div className="p-4">
      {skills.length === 0 ? <p className="mb-3 text-sm text-muted">No skills listed yet.</p> : null}
      <ul className="mb-3 flex flex-wrap gap-2">
        {skills.map((s) => (
          <li key={s.skillId} className="flex items-center gap-1 rounded-full border border-line bg-page py-0.5 pr-1 pl-3 text-sm">
            <span className="font-semibold">{s.name}</span>
            {editable ? (
              <>
                <ActionForm action={setSkill}>
                  <input type="hidden" name="userId" value={userId} />
                  <input type="hidden" name="skillId" value={s.skillId} />
                  <select
                    name="level"
                    aria-label={`${s.name} level`}
                    className="rounded border-none bg-transparent text-xs"
                    defaultValue={s.level}
                    onChange={(e) => e.currentTarget.form?.requestSubmit()}
                  >
                    {SKILL_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {SKILL_LEVEL_LABEL[l]}
                      </option>
                    ))}
                  </select>
                </ActionForm>
                <ActionForm action={removeSkill}>
                  <input type="hidden" name="userId" value={userId} />
                  <input type="hidden" name="skillId" value={s.skillId} />
                  <button className="rounded-full px-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Remove ${s.name}`}>
                    ×
                  </button>
                </ActionForm>
              </>
            ) : (
              <span className="pr-2 text-xs text-muted">{SKILL_LEVEL_LABEL[s.level]}</span>
            )}
          </li>
        ))}
      </ul>
      {editable ? (
        <ActionForm action={setSkill} className="flex flex-wrap items-end gap-2" resetOnSuccess>
          <input type="hidden" name="userId" value={userId} />
          <label>
            <span className="label">Add a skill</span>
            <select className="input" name="skillId" required defaultValue="">
              <option value="" disabled>
                From the catalogue…
              </option>
              {catalogue
                .filter((c) => !have.has(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            <span className="label">Level</span>
            <select className="input" name="level" defaultValue="intermediate">
              {SKILL_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {SKILL_LEVEL_LABEL[l]}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-sm">Add</button>
        </ActionForm>
      ) : null}
    </div>
  );
}

export function NewSkillForm() {
  return (
    <ActionForm action={createSkill} className="flex flex-wrap items-end gap-2 p-4" resetOnSuccess>
      <label>
        <span className="label">Skill</span>
        <input className="input" name="name" required />
      </label>
      <label>
        <span className="label">Category</span>
        <input className="input" name="category" placeholder="e.g. Languages" />
      </label>
      <button className="btn btn-primary">Add to catalogue</button>
    </ActionForm>
  );
}

export function SkillRow({ skill }: { skill: { id: string; name: string; category: string | null; people: number } }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <ActionForm action={renameSkill} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={skill.id} />
        <input className="input w-48" name="name" defaultValue={skill.name} aria-label="Skill name" required />
        <input className="input w-40" name="category" defaultValue={skill.category ?? ""} aria-label="Category" />
        <button className="btn btn-sm">Save</button>
      </ActionForm>
      <span className="pb-1 text-xs text-muted">{skill.people} people</span>
      <ActionForm action={deleteSkill} confirm={`Delete ${skill.name}? It is removed from ${skill.people} people.`}>
        <input type="hidden" name="id" value={skill.id} />
        <button className="btn btn-sm btn-danger">Delete</button>
      </ActionForm>
    </div>
  );
}
