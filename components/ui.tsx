import { ArrowLeft, ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Dialog } from "@/components/dialog";
import { PROJECT_STATUS_LABEL, REQUEST_STATUS_LABEL, TASK_STATUS_LABEL, type ProjectStatus, type RequestStatus, type TaskStatus } from "@/lib/constants";
import { formatDay, type Day } from "@/lib/dates";
import { WEEK_STATE_LABEL, type WeekState } from "@/lib/delivery";

export type Crumb = { href: string; label: string };

/** The page's title, the way back up (crumbs: client, then project, …; or `back`: one link with an arrow) and what you can do here. */
export function PageHeader({ title, subtitle, actions, crumbs = [], back, kind, pinActions = false }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; crumbs?: Crumb[]; back?: Crumb; kind?: string; /** Keeps the actions at the top right on a phone too, instead of under the title. */ pinActions?: boolean }) {
  return (
    <header className="card card-pad mb-6">
      {back ? (
        <Link href={back.href} className="link mb-3 inline-flex items-center gap-2 pointer-coarse:min-h-11">
          <ArrowLeft aria-hidden size={18} />
          {back.label}
        </Link>
      ) : null}
      {crumbs.length ? (
        <nav aria-label="Breadcrumb" className="mb-2 text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {crumbs.map((crumb, i) => (
              <li key={crumb.href} className="flex items-center gap-2">
                {i ? <span aria-hidden>/</span> : null}
                <Link href={crumb.href} className="inline-flex items-center pointer-coarse:min-h-11 hover:text-brand hover:underline">
                  {crumb.label}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className={`flex items-start justify-between gap-y-3 ${pinActions ? "gap-x-3" : "flex-wrap gap-x-6"}`}>
        <div className="min-w-0">
          {kind ? <Kind>{kind}</Kind> : null}
          <h1 className="h1">{title}</h1>
          {subtitle ? <div className="mt-1 max-w-3xl text-muted">{subtitle}</div> : null}
        </div>
        {actions ? <div className={`flex flex-wrap items-center gap-2 ${pinActions ? "shrink-0" : ""}`}>{actions}</div> : null}
      </div>
    </header>
  );
}

/** What the name under it is ("Client", "Project", "Manager"), so two names are never mistaken for each other. */
export function Kind({ children }: { children: ReactNode }) {
  return <div className="text-xs text-muted">{children}</div>;
}

/** A link where the viewer may open it, plain text where they may not. */
export function LinkIf({ ok, href, className = "link", children }: { ok: boolean; href: string; className?: string; children: ReactNode }) {
  if (!ok) return <span className="font-semibold">{children}</span>;
  return (
    <Link className={className} href={href}>
      {children}
    </Link>
  );
}

export function Section({ title, actions, children, className = "" }: { title: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card mb-6 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
        <h2 className="h2">{title}</h2>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {/* A table too wide for the screen scrolls inside its own box, never the page. */}
      <div className="has-[>table]:overflow-x-auto">{children}</div>
    </section>
  );
}

/** A section that starts closed: worth having on the page, rarely needed. */
export function FoldedSection({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <details className="group card mb-6">
      <summary className="flex list-none items-center justify-between gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <h2 className="h2">{title}</h2>
        <ChevronDown aria-hidden size={20} className="text-muted group-open:rotate-180" />
      </summary>
      <div className="border-t border-line has-[>table]:overflow-x-auto">{children}</div>
    </details>
  );
}

/** The rest of a list that was cut off (lib/lists.ts), folded under it. `label` says what: "3 more projects". */
export function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="border-t border-line">
      <summary className="px-4 py-3 text-sm font-semibold text-muted hover:text-brand">{label}</summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}

/** Label and value pairs. */
export function Facts({ items, className = "" }: { items: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={`grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm ${className}`}>
      {items.map(([label, value]) => (
        <Fragment key={label}>
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words">{value ?? "—"}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-muted">{children}</p>;
}

const taskTone: Record<TaskStatus, string> = { todo: "badge-muted", in_progress: "badge-brand", blocked: "badge-danger", done: "badge-ok" };
export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <span className={`badge ${taskTone[status]}`}>{TASK_STATUS_LABEL[status]}</span>;
}

/** Not started is red, under way is yellow, finished is green (the guide's status colours). */
const projectTone: Record<ProjectStatus, string> = { planned: "badge-danger", active: "badge-warn", closed: "badge-ok" };
export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <span className={`badge ${projectTone[status]}`}>{PROJECT_STATUS_LABEL[status]}</span>;
}

const requestTone: Record<RequestStatus, string> = { pending: "badge-warn", approved: "badge-ok", declined: "badge-danger", withdrawn: "badge-muted" };
export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return <span className={`badge ${requestTone[status]}`}>{REQUEST_STATUS_LABEL[status]}</span>;
}

const weekTone: Record<WeekState, string> = { free: "badge badge-brand", on_track: "badge badge-ok", at_risk: "badge badge-warn", overdue: "badge badge-danger" };
/** The word on its status colour, as the brand guide pairs them. */
export function WeekStateBadge({ state }: { state: WeekState }) {
  return <span className={`whitespace-nowrap ${weekTone[state]}`}>{WEEK_STATE_LABEL[state]}</span>;
}

/** A due date that says "Overdue" in words when it has passed on open work. `label` adds "Due" where no column says it. */
export function Due({ date, closed = false, today, label = false }: { date: Day | null; closed?: boolean; today: Day; label?: boolean }) {
  if (!date) return <span className="text-muted">No due date</span>;
  if (!closed && date < today) return <span className="font-semibold whitespace-nowrap text-danger">Overdue · {formatDay(date)}</span>;
  return (
    <span className="whitespace-nowrap">
      {label ? "Due " : ""}
      {formatDay(date)}
    </span>
  );
}

export function Progress({ done, total, noun = "tasks" }: { done: number; total: number; noun?: string }) {
  if (total === 0) return <span className="text-xs text-muted">No {noun} yet</span>;
  const pct = Math.round((done / total) * 100);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-2 w-20 overflow-hidden rounded-full bg-brand-soft" role="progressbar" aria-label={`${noun} done`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span className="block h-full bg-brand" style={{ width: `${pct}%` }} />
      </span>
      <span className="font-sans text-xs font-normal whitespace-nowrap text-muted">
        {done} of {total} {noun} done
      </span>
    </span>
  );
}

const statTone = { danger: "text-danger", warn: "text-warn", ok: "text-ok" };
type StatProps = { label: string; value: ReactNode; tone?: keyof typeof statTone };

function StatFace({ label, value, tone }: StatProps) {
  return (
    <>
      <span className={`block font-heading text-3xl font-semibold ${tone ? statTone[tone] : ""}`}>{value}</span>
      <span className="mt-1 block text-sm text-muted">{label}</span>
    </>
  );
}

export function Stat(props: StatProps) {
  return (
    <div className="card card-pad">
      <StatFace {...props} />
    </div>
  );
}

/** A number that opens the list behind it. */
export function StatList({ title, children, ...face }: StatProps & { title: ReactNode; children: ReactNode }) {
  return (
    <Dialog
      title={title}
      className="group card card-pad relative flex w-full items-start text-left hover:border-brand"
      trigger={
        <span className="block">
          <StatFace {...face} />
          <ChevronRight aria-hidden size={20} className="absolute top-4 right-4 text-muted group-hover:text-brand" />
        </span>
      }
    >
      {children}
    </Dialog>
  );
}

/** Rows of people (or anything) in a pop-up: a name that opens, and one fact on the right. */
export function NameList({ rows, empty }: { rows: { key: string; href: string; name: string; note?: ReactNode; fact?: ReactNode }[]; empty: string }) {
  if (rows.length === 0) return <p className="text-muted">{empty}</p>;
  return (
    <ul className="-my-3 divide-y divide-line">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center justify-between gap-4 py-3">
          <span className="min-w-0">
            <Link className="link" href={row.href}>
              {row.name}
            </Link>
            {row.note ? <span className="block text-sm text-muted">{row.note}</span> : null}
          </span>
          {row.fact ? <span className="shrink-0 text-right text-sm">{row.fact}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Filters above a list. */
export function FilterBar({ children, clearHref }: { children: ReactNode; clearHref?: string | null }) {
  return (
    <form className="card card-pad mb-6 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
      {children}
      <div className="col-span-2 flex gap-2">
        <button className="btn btn-primary">Filter</button>
        {clearHref ? (
          <Link className="btn" href={clearHref}>
            Clear
          </Link>
        ) : null}
      </div>
    </form>
  );
}

/** Two or more ways to look at the same page. */
export function Views({ label, items }: { label: string; items: { href: string; label: ReactNode; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="inline-flex rounded-md border border-line bg-surface p-1">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`inline-flex items-center rounded px-3 py-1 text-sm font-semibold whitespace-nowrap pointer-coarse:min-h-11 ${item.active ? "bg-brand text-white" : "text-ink hover:text-brand"}`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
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
