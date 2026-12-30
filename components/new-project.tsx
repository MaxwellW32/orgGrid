"use client";

import { Check, Copy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { createProject } from "@/actions/organizations";
import { ActionForm, Choices, Field, FORM_GRID, SubmitButton } from "@/components/action-form";
import { AiButton, AiError, attempt, Suggested, Thinking, useAi } from "@/components/ai";
import { SowInput } from "@/components/sow-input";
import { Section } from "@/components/ui";
import type { ProjectSuggestion } from "@/lib/ai/plan";
import { capacityCheck, type Booking } from "@/lib/capacity";
import { LIMITS, PROJECT_LIMIT, PROJECT_STATUS_LABEL, PROJECT_STATUSES } from "@/lib/constants";
import type { Health } from "@/lib/health";
import { HEALTH_LABEL } from "@/lib/health";

export type ManagerChoice = { id: string; name: string; title: string | null; bookings: Booking[]; leads: { name: string; client: string; health: Health }[] };

/**
 * A new project, from the statement of work down: give it the contract, let AI fill in the rest, choose who leads it.
 * Everything can be typed by hand, and nothing AI fills in replaces what someone typed.
 */
export function NewProject({ organizationId, managers, defaultStart, ai }: { organizationId: string; managers: ManagerChoice[]; defaultStart: string; ai: boolean }) {
  const router = useRouter();
  const [sow, setSow] = useState("");
  const [values, setValues] = useState({ name: "", description: "", startDate: defaultStart, endDate: "" });
  const [managerId, setManagerId] = useState("");
  const [suggestion, setSuggestion] = useState<ProjectSuggestion | null>(null);
  const filled = useRef<Partial<typeof values>>({ startDate: defaultStart });
  const { busy, error, ask } = useAi();
  const set = (field: keyof typeof values) => (event: { target: { value: string } }) => setValues((v) => ({ ...v, [field]: event.target.value }));

  async function fill() {
    const answer = await ask<ProjectSuggestion>("project", { organizationId, sow });
    if (!answer) return;
    setSuggestion(answer);
    // Only what is empty, or what AI put there last time.
    const before = filled.current;
    setValues((now) => {
      const next = { ...now };
      for (const field of ["name", "description", "startDate", "endDate"] as const) if (answer[field] && (!now[field] || now[field] === before[field])) next[field] = answer[field];
      return next;
    });
    filled.current = { name: answer.name, description: answer.description, startDate: answer.startDate || defaultStart, endDate: answer.endDate };
  }

  const wanted = { projectId: "", start: values.startDate || defaultStart, end: values.endDate || null };
  const place = (id: string) => {
    const at = suggestion?.managers.findIndex((m) => m.id === id) ?? -1;
    return at < 0 ? 99 : at;
  };
  const choices = managers
    .map((m) => ({ ...m, fits: capacityCheck("manager", m.bookings, wanted).ok, reason: suggestion?.managers.find((s) => s.id === m.id)?.reason }))
    .sort((a, b) => Number(b.fits) - Number(a.fits) || place(a.id) - place(b.id) || a.leads.length - b.leads.length || a.name.localeCompare(b.name));
  const best = choices.find((m) => m.fits && m.reason)?.id;

  return (
    <ActionForm
      action={async (form) => {
        const result = await attempt(createProject(form));
        if (result.ok) router.push(`/projects/${result.data.id}/setup`);
        return result;
      }}
    >
      <input type="hidden" name="organizationId" value={organizationId} />
      <div className="grid items-start gap-x-6 lg:grid-cols-2">
        <div className="min-w-0">
          <Section title="1. Statement of work">
            <div className="p-4">
              <SowInput text={sow} onText={setSow} rows={16} />
            </div>
            {ai ? (
              <div className="flex flex-wrap items-center gap-3 rounded-b-lg border-t border-line bg-brand-soft p-4">
                <AiButton busy={busy} onClick={fill} disabled={sow.trim().length < 40}>
                  {busy ? "Reading it…" : suggestion ? "Read it again" : "Fill in the project from this"}
                </AiButton>
                <span className="min-w-0 flex-1 basis-48 text-sm text-muted">AI fills in the details and suggests who could lead it. You check everything.</span>
              </div>
            ) : null}
            <AiError>{error}</AiError>
          </Section>
          {suggestion?.questions.length ? <Questions questions={suggestion.questions} /> : null}
        </div>

        <div className="min-w-0">
          <Section title="2. The project" actions={suggestion ? <Suggested /> : null}>
            {busy ? <Thinking rows={1} steps={["Reading the statement of work", "Finding the dates and the scope", "Comparing the managers"]} /> : null}
            <div className={`p-4 ${FORM_GRID} ${busy ? "hidden" : ""}`}>
              <Field label="Project name" wide>
                <input className="input" name="name" value={values.name} onChange={set("name")} maxLength={LIMITS.name} required />
              </Field>
              <Field label="Description" wide>
                <textarea className="input" name="description" rows={4} value={values.description} onChange={set("description")} />
              </Field>
              <Field label="Starts">
                <input className="input" type="date" name="startDate" value={values.startDate} onChange={set("startDate")} required />
              </Field>
              <Field label="Ends (optional)">
                <input className="input" type="date" name="endDate" value={values.endDate} min={values.startDate} onChange={set("endDate")} />
              </Field>
              <Field label="Status" wide>
                <select className="input" name="status" defaultValue="active">
                  <Choices items={PROJECT_STATUSES.map((s) => ({ id: s, name: PROJECT_STATUS_LABEL[s] }))} />
                </select>
              </Field>
            </div>
          </Section>

          <Section title="3. Who leads it">
            <fieldset className="grid gap-2 p-4">
              <legend className="sr-only">Manager</legend>
              {choices.map((m) => (
                <label key={m.id} className={`flex gap-3 rounded-lg border p-3 ${m.fits ? "cursor-pointer hover:border-brand" : "bg-page"} ${managerId === m.id ? "border-brand bg-brand-soft" : "border-line"}`}>
                  <input type="radio" className="mt-1 size-4 shrink-0 accent-brand" name="managerId" value={m.id} checked={managerId === m.id} disabled={!m.fits} onChange={() => setManagerId(m.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <strong>{m.name}</strong>
                      {m.id === best ? <span className="badge badge-ok">Best fit</span> : m.fits && m.reason ? <Suggested /> : null}
                      <span className="ml-auto text-sm text-muted">{m.fits ? `${m.leads.length} of ${PROJECT_LIMIT.manager} projects` : "No room on these dates"}</span>
                    </span>
                    {m.fits && m.reason ? <span className="mt-1 block text-sm">{m.reason}</span> : null}
                    <span className="mt-0.5 block text-sm text-muted">{m.leads.length ? m.leads.map((p) => `${p.name}, ${p.client} (${HEALTH_LABEL[p.health].toLowerCase()})`).join(" · ") : "Not leading anything now"}</span>
                  </span>
                </label>
              ))}
              <label className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:border-brand ${managerId === "" ? "border-brand bg-brand-soft" : "border-line"}`}>
                <input type="radio" className="size-4 accent-brand" name="managerId" value="" checked={managerId === ""} onChange={() => setManagerId("")} />
                Decide later
              </label>
            </fieldset>
          </Section>

          <div className="card card-pad mb-6 flex flex-wrap items-center gap-3">
            <SubmitButton>Create project and plan it</SubmitButton>
            <Link className="btn" href={`/organizations/${organizationId}`}>
              Cancel
            </Link>
            <span className="min-w-0 flex-1 basis-48 text-sm text-muted">Next: deliverables, team and tasks. You can stop and come back any time.</span>
          </div>
        </div>
      </div>
    </ActionForm>
  );
}

function Questions({ questions }: { questions: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <Section
      title="Worth asking the client"
      actions={
        <button
          type="button"
          className="btn btn-sm"
          onClick={() =>
            navigator.clipboard.writeText(questions.map((q, i) => `${i + 1}. ${q}`).join("\n")).then(
              () => setCopied(true),
              () => toast.error("Couldn't copy. Select the text instead."),
            )
          }
        >
          {copied ? <Check aria-hidden size={16} /> : <Copy aria-hidden size={16} />}
          {copied ? "Copied" : "Copy"}
        </button>
      }
    >
      <ol className="list-decimal space-y-2 py-4 pr-4 pl-9">
        {questions.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ol>
    </Section>
  );
}
