import Link from "next/link";
import type { ReactNode } from "react";
import { HEALTH_LOOK, type HealthRow } from "@/components/health";
import { Empty, Section } from "@/components/ui";
import { formatWeek, formatWeekRange } from "@/lib/dates";
import type { FinishedWeek } from "@/lib/delivery";
import { HEALTH_LABEL, HEALTH_ORDER, plural, troubles, type Health } from "@/lib/health";
import { cutOff } from "@/lib/lists";

// The two charts at the top of Reports. Plain HTML, drawn on the server: nothing to load, and every mark says what it is
// on hover, by keyboard and to a screen reader.

/** What is off track is loud; the rest is as quiet as its badge. */
const BLOCK: Record<Health, string> = {
  off_track: "bg-danger text-white",
  attention: "bg-warn-soft text-warn",
  on_track: "bg-ok-soft text-ok",
  not_started: "bg-page text-muted",
};

const TIP = "pointer-events-none absolute bottom-full z-10 mb-2 hidden w-max max-w-56 rounded-md bg-ink px-3 py-2 text-left text-xs font-normal text-white group-hover:block group-focus-visible:block";

const CLIENTS_SHOWN = 8;
/** About two lines of blocks; the worst come first, and the client's page has the rest. */
const BLOCKS_SHOWN = 9;

/** One block for each project, on its client's line: the shape of trouble, and whose it is. A block opens its project. */
export function HealthByClient({ rows, canOpen }: { rows: HealthRow[]; canOpen: (projectId: string) => boolean }) {
  // `rows` come worst first, so a client stands where its worst project does.
  const clients = [...Map.groupBy(rows, (r) => r.organizationId).values()];
  const used = HEALTH_ORDER.filter((health) => rows.some((r) => r.health.health === health));
  const line = (projects: HealthRow[]) => {
    const { shown, rest } = cutOff(projects, BLOCKS_SHOWN);
    return (
      <li key={projects[0]!.organizationId} className="grid grid-cols-[8.5rem_1fr] items-start gap-x-3 py-1.5 sm:grid-cols-[11rem_1fr]">
        <span className="pt-1 text-sm font-semibold break-words">{projects[0]!.organizationName}</span>
        <ul className="flex flex-wrap gap-1">
          {shown.map((p) => (
            <li key={p.id}>
              <ProjectBlock project={p} open={canOpen(p.id)} />
            </li>
          ))}
          {rest.length ? (
            <li>
              <Link
                href={`/organizations/${projects[0]!.organizationId}`}
                aria-label={`${rest.length} more projects for ${projects[0]!.organizationName}`}
                className="grid h-7 w-10 place-items-center rounded bg-brand-soft text-sm font-semibold text-brand-strong hover:outline-2 hover:outline-offset-1 hover:outline-brand pointer-coarse:h-11 pointer-coarse:w-12"
              >
                +{rest.length}
              </Link>
            </li>
          ) : null}
        </ul>
      </li>
    );
  };
  return (
    <Section title="Health by client">
      <ul className="px-4 pt-2.5">{clients.slice(0, CLIENTS_SHOWN).map(line)}</ul>
      {clients.length > CLIENTS_SHOWN ? (
        <details className="px-4">
          <summary className="py-1.5 text-sm font-semibold text-muted hover:text-brand">{plural(clients.length - CLIENTS_SHOWN, "more client")}</summary>
          <ul>{clients.slice(CLIENTS_SHOWN).map(line)}</ul>
        </details>
      ) : null}
      <Legend items={used.map((health) => ({ label: HEALTH_LABEL[health], swatch: <Swatch health={health} /> }))} />
    </Section>
  );
}

function Swatch({ health }: { health: Health }) {
  const Icon = HEALTH_LOOK[health].icon;
  return (
    <span aria-hidden className={`grid size-5 place-items-center rounded ${BLOCK[health]}`}>
      <Icon size={13} />
    </span>
  );
}

function ProjectBlock({ project: p, open }: { project: HealthRow; open: boolean }) {
  const { health } = p.health;
  const Icon = HEALTH_LOOK[health].icon;
  const why = troubles(p.health) || (p.health.todo[0] && health !== "on_track" ? p.health.todo[0].what : "");
  const look = `group relative grid h-7 w-10 place-items-center rounded pointer-coarse:h-11 pointer-coarse:w-12 ${BLOCK[health]}`;
  const inside = (
    <>
      <Icon aria-hidden size={16} />
      <span className={`${TIP} left-0`}>
        <span className="block font-semibold">{p.name}</span>
        <span className="block">
          {HEALTH_LABEL[health]}
          {why ? `: ${why}` : ""}
        </span>
      </span>
    </>
  );
  const label = `${p.name}: ${HEALTH_LABEL[health]}${why ? `, ${why}` : ""}`;
  return open ? (
    <Link href={`/projects/${p.id}`} aria-label={label} className={`${look} hover:outline-2 hover:outline-offset-1 hover:outline-brand`}>
      {inside}
    </Link>
  ) : (
    <span role="img" aria-label={label} tabIndex={0} className={look}>
      {inside}
    </span>
  );
}

function Legend({ items }: { items: { label: string; swatch: ReactNode }[] }) {
  return (
    <ul aria-label="What the colours mean" className="flex flex-wrap gap-x-4 gap-y-1 px-4 pt-2 pb-3 text-xs text-muted">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          {item.swatch}
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** Bottom to top; the same colours as the bars in the list of projects. */
const PARTS = [
  { key: "onTime", label: "On time", fill: "bg-brand" },
  { key: "late", label: "Late", fill: "bg-danger" },
  { key: "noDue", label: "No due date", fill: "bg-glacier" },
] as const;

const totalOf = (week: FinishedWeek) => week.onTime + week.late + week.noDue;
/** "4 on time, 1 late". */
const inWords = (week: FinishedWeek) =>
  PARTS.filter((p) => week[p.key])
    .map((p) => `${week[p.key]} ${p.label.toLowerCase()}`)
    .join(", ") || "Nothing finished";

/** Tasks finished in each of the last weeks, on time and late: is it getting better? */
export function FinishedChart({ weeks }: { weeks: FinishedWeek[] }) {
  const sum = (key: (typeof PARTS)[number]["key"]) => weeks.reduce((n, week) => n + week[key], 0);
  const dated = sum("onTime") + sum("late");
  const most = Math.max(...weeks.map(totalOf));
  return (
    <Section title="Finished each week" className="flex flex-col [&>:last-child]:flex [&>:last-child]:grow [&>:last-child]:flex-col" actions={dated ? <span className="text-sm text-muted">{Math.round((sum("onTime") / dated) * 100)}% on time over {weeks.length} weeks</span> : null}>
      {most === 0 ? (
        <Empty>Nothing was finished in the last {weeks.length} weeks.</Empty>
      ) : (
        <>
          {/* Beside a long list of clients it grows to the same height. */}
          <ol className="flex min-h-52 grow items-stretch px-4 pt-4">
            {weeks.map((week, i) => {
              const total = totalOf(week);
              // Every third week is named, counted back from this one, so the names fit on a phone.
              const named = (weeks.length - 1 - i) % 3 === 0;
              return (
                <li key={week.weekStart} className="flex min-w-0 flex-1 flex-col">
                  <span role="img" tabIndex={0} aria-label={`${formatWeekRange(week.weekStart)}: ${inWords(week)}`} className="group relative flex min-h-0 flex-1 flex-col items-center justify-end border-b border-line hover:bg-page">
                    {total ? <span className="mb-0.5 text-xs text-muted">{total}</span> : null}
                    {/* The number on top of the tallest column takes some of the height. */}
                    <span className="flex w-3/5 max-w-6 flex-col-reverse gap-0.5" style={{ height: `${(total / most) * 86}%` }}>
                      {PARTS.map((part) => (week[part.key] ? <span key={part.key} className={`${part.fill} min-h-0.5 last:rounded-t`} style={{ flexGrow: week[part.key], flexBasis: 0 }} /> : null))}
                    </span>
                    <span className={`${TIP} ${i < weeks.length / 2 ? "left-0" : "right-0"}`}>
                      <span className="block font-semibold">{formatWeekRange(week.weekStart)}</span>
                      <span className="block">{inWords(week)}</span>
                    </span>
                  </span>
                  <span aria-hidden className="relative h-6 text-xs text-muted">
                    {named ? <span className="absolute top-1 left-1/2 -translate-x-1/2 whitespace-nowrap">{formatWeek(week.weekStart)}</span> : null}
                  </span>
                </li>
              );
            })}
          </ol>
          <Legend items={PARTS.filter((p) => sum(p.key)).map((p) => ({ label: p.label, swatch: <span aria-hidden className={`size-2.5 rounded-sm ${p.fill}`} /> }))} />
        </>
      )}
    </Section>
  );
}
