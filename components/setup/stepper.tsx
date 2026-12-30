import { Check } from "lucide-react";
import Link from "next/link";

export const STEPS = ["sow", "deliverables", "team", "tasks"] as const;
export type Step = (typeof STEPS)[number];
export const STEP_LABEL: Record<Step, string> = { sow: "Statement of work", deliverables: "Deliverables", team: "Team", tasks: "Tasks" };

/** Where the plan stands. Every step can be opened at any time: planning is done a bit at a time. */
export function Stepper({ projectId, current, state }: { projectId: string; current: Step; state: Record<Step, { done: boolean; fact: string }> }) {
  return (
    <nav aria-label="Planning steps" className="card mb-6 overflow-hidden">
      <ol className="grid grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, i) => {
          const { done, fact } = state[step];
          const active = step === current;
          return (
            <li key={step} className="min-w-0 border-line not-last:border-r max-lg:nth-2:border-r-0 max-lg:nth-[-n+2]:border-b">
              <Link href={`/projects/${projectId}/setup?step=${step}`} aria-current={active ? "step" : undefined} className={`flex h-full items-center gap-3 px-4 py-3 ${active ? "bg-brand-soft" : "hover:bg-page"}`}>
                <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${done ? "bg-ok-soft text-ok" : active ? "bg-brand text-white" : "bg-page text-muted"}`}>
                  {done ? <Check size={18} /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block font-semibold ${active ? "text-brand-strong" : ""}`}>{STEP_LABEL[step]}</span>
                  <span className="block text-sm text-muted">{fact}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The way back and on, under every step. */
export function StepButtons({ projectId, current }: { projectId: string; current: Step }) {
  const at = STEPS.indexOf(current);
  const href = (step: Step) => `/projects/${projectId}/setup?step=${step}`;
  return (
    <div className="card card-pad mb-6 flex flex-wrap items-center gap-2">
      {at > 0 ? (
        <Link className="btn" href={href(STEPS[at - 1])}>
          Back
        </Link>
      ) : null}
      {at < STEPS.length - 1 ? (
        <Link className="btn btn-primary" href={href(STEPS[at + 1])}>
          Next: {STEP_LABEL[STEPS[at + 1]].toLowerCase()}
        </Link>
      ) : (
        <Link className="btn btn-primary" href={`/projects/${projectId}`}>
          Open the project
        </Link>
      )}
      <span className="text-sm text-muted">Everything is saved as you go.</span>
    </div>
  );
}
