import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Dialog } from "@/components/dialog";
import { PlanGrid, PlanWeek, WeekNav } from "@/components/plan";
import { FilterBar, NameList, Options, PageHeader, Section, Views, WeekStateBadge } from "@/components/ui";
import { formatWeekRange } from "@/lib/dates";
import { allSkills } from "@/lib/dal/people";
import { weeklyPlan, weekFrom } from "@/lib/dal/plan";
import { allProjectsForChart, managers, openableProjects } from "@/lib/dal/projects";
import { WEEK_STATE_LABEL, type WeekState } from "@/lib/delivery";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Weekly schedule" };

const STATES: WeekState[] = ["overdue", "at_risk", "on_track", "free"];
const FULL_PLAN_WEEKS = 6;

/** One week at a time; the full schedule (`?view=full`) puts several side by side. */
export default async function PlanPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const viewer = await requireViewer();
  if (viewer.role === "staff") redirect(`/reports/people/${viewer.userId}`);
  const params = await searchParams;
  const full = params.view === "full";
  const start = weekFrom(params.week);
  const filters = { projectId: params.project || undefined, managerId: params.manager || undefined, skillId: params.skill || undefined };
  const [plan, projects, managerList, skills, canOpen] = await Promise.all([
    weeklyPlan({ ...filters, start, weeks: full ? FULL_PLAN_WEEKS : 1 }),
    allProjectsForChart(),
    managers(),
    allSkills(),
    openableProjects(viewer),
  ]);
  /** This page with some of its address changed; an empty value takes that part out. */
  const hrefWith = (change: Record<string, string>) => {
    const next = { project: params.project, manager: params.manager, skill: params.skill, week: params.week, view: params.view, ...change };
    const query = new URLSearchParams(Object.entries(next).filter((entry): entry is [string, string] => Boolean(entry[1])));
    return query.size ? `/plan?${query}` : "/plan";
  };
  const filtered = Boolean(filters.projectId || filters.managerId || filters.skillId);
  return (
    <>
      <PageHeader
        title="Weekly schedule"
        subtitle="Who is on what, and what is due."
        actions={
          <Views
            label="How many weeks"
            items={[
              { href: hrefWith({ view: "" }), label: "One week", active: !full },
              { href: hrefWith({ view: "full" }), label: "Full schedule", active: full },
            ]}
          />
        }
      />
      <FilterBar clearHref={filtered ? hrefWith({ project: "", manager: "", skill: "" }) : null}>
        {full ? <input type="hidden" name="view" value="full" /> : null}
        {params.week ? <input type="hidden" name="week" value={start} /> : null}
        <label className="col-span-2 sm:max-w-72">
          <span className="label">Project</span>
          <select className="input" name="project" defaultValue={filters.projectId ?? ""}>
            <Options items={projects.map((p) => ({ id: p.id, name: `${p.organizationName} · ${p.name}` }))} empty="All projects" />
          </select>
        </label>
        <label>
          <span className="label">Manager</span>
          <select className="input" name="manager" defaultValue={filters.managerId ?? ""}>
            <Options items={managerList} empty="All managers" />
          </select>
        </label>
        <label>
          <span className="label">Skill</span>
          <select className="input" name="skill" defaultValue={filters.skillId ?? ""}>
            <Options items={skills} empty="Any skill" />
          </select>
        </label>
      </FilterBar>
      {full ? null : (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {STATES.map((state) => {
            const rows = plan.rows.filter((r) => r.cells[0]!.state === state);
            return (
              <Dialog
                key={state}
                className="btn btn-sm"
                label={`${WEEK_STATE_LABEL[state]}: ${rows.length}. See who`}
                trigger={
                  <>
                    {rows.length} <WeekStateBadge state={state} />
                  </>
                }
                title={`${WEEK_STATE_LABEL[state]}, ${formatWeekRange(start)} (${rows.length})`}
              >
                <NameList
                  empty="Nobody."
                  rows={rows.map((r) => ({ key: r.person.id, href: `/people/${r.person.id}`, name: r.person.name, note: r.person.title, fact: <span className="text-muted">{r.cells[0]!.projects.map((p) => p.name).join(", ")}</span> }))}
                />
              </Dialog>
            );
          })}
        </div>
      )}
      <Section title={`${plan.rows.length} ${plan.rows.length === 1 ? "person" : "people"}`}>
        <WeekNav start={start} thisWeek={plan.thisWeek} weeks={full ? FULL_PLAN_WEEKS : 1} hrefFor={(week) => hrefWith({ week: week === plan.thisWeek ? "" : week })} />
        {full ? <PlanGrid weeks={plan.weeks} rows={plan.rows} thisWeek={plan.thisWeek} canOpen={canOpen} /> : <PlanWeek rows={plan.rows} canOpen={canOpen} />}
      </Section>
      <p className="card px-4 py-3 text-xs text-muted">
        Overdue: a task&apos;s due date has passed and it is still open. At risk: something due this week or next hasn&apos;t started or is blocked. Free: on no project that week.
      </p>
    </>
  );
}
