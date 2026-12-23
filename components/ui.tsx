import Link from "next/link";
import type { ReactNode } from "react";
import { PROJECT_STATUS_LABEL, REQUEST_STATUS_LABEL, TASK_STATUS_LABEL, type ProjectStatus, type RequestStatus, type TaskStatus } from "@/lib/constants";
import { formatDay, type Day } from "@/lib/dates";
import { WEEK_STATE_LABEL, type WeekState } from "@/lib/delivery";

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-5">
      {back ? (
        <Link href={back.href} className="mb-1 inline-block text-sm text-muted hover:text-ink">
          ← {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="h1">{title}</h1>
          {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export function Section({ title, actions, children, className = "" }: { title: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card mb-5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <h2 className="h2">{title}</h2>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      <div>{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

export function Field({ label, children, className = "", hint }: { label: string; children: ReactNode; className?: string; hint?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

const taskTone: Record<TaskStatus, string> = { todo: "badge-muted", in_progress: "badge-brand", blocked: "badge-danger", done: "badge-ok" };
export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <span className={`badge ${taskTone[status]}`}>{TASK_STATUS_LABEL[status]}</span>;
}

const projectTone: Record<ProjectStatus, string> = { planned: "badge-muted", active: "badge-ok", closed: "badge-muted" };
export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <span className={`badge ${projectTone[status]}`}>{PROJECT_STATUS_LABEL[status]}</span>;
}

const requestTone: Record<RequestStatus, string> = { pending: "badge-warn", approved: "badge-ok", declined: "badge-danger", withdrawn: "badge-muted" };
export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return <span className={`badge ${requestTone[status]}`}>{REQUEST_STATUS_LABEL[status]}</span>;
}

const weekTone: Record<WeekState, string> = { free: "badge-free", on_track: "badge-ok", at_risk: "badge-warn", overdue: "badge-danger" };
export function WeekStateBadge({ state }: { state: WeekState }) {
  return <span className={`badge ${weekTone[state]}`}>{WEEK_STATE_LABEL[state]}</span>;
}

/** A due date that says "Overdue" in words when it has passed on open work. */
export function Due({ date, closed = false, today }: { date: Day | null; closed?: boolean; today: Day }) {
  if (!date) return <span className="text-muted">No due date</span>;
  if (!closed && date < today) return <span className="font-semibold text-danger">Overdue · {formatDay(date)}</span>;
  return <span>{formatDay(date)}</span>;
}

export function Progress({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full bg-page ring-1 ring-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-ok" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-muted">
        {done} of {total} done
      </span>
    </div>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "danger" | "warn" | "ok" | "free" }) {
  const color = tone === "danger" ? "text-danger" : tone === "warn" ? "text-warn" : tone === "ok" ? "text-ok" : tone === "free" ? "text-free" : "text-ink";
  return (
    <div className="card card-pad">
      <div className="text-xs font-semibold text-muted uppercase tracking-wide">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${color}`}>{value}</div>
    </div>
  );
}

export function Options({ items, empty }: { items: { id: string; name: string }[]; empty?: string }) {
  return (
    <>
      {empty !== undefined ? <option value="">{empty}</option> : null}
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </>
  );
}
