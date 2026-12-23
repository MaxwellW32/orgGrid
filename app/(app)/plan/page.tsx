import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PlanGrid } from "@/components/plan-grid";
import { Options, PageHeader, Section, WeekStateBadge } from "@/components/ui";
import { allSkills } from "@/lib/dal/people";
import { weeklyPlan } from "@/lib/dal/plan";
import { allProjectsForChart, managers } from "@/lib/dal/projects";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Weekly plan" };

export default async function PlanPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const viewer = await requireViewer();
  if (viewer.role === "staff") redirect(`/reports/people/${viewer.userId}`);
  const params = await searchParams;
  const filters = { projectId: params.project || undefined, managerId: params.manager || undefined, skillId: params.skill || undefined };
  const [plan, projects, managerList, skills] = await Promise.all([weeklyPlan(filters), allProjectsForChart(), managers(), allSkills()]);
  const counts = plan.rows.reduce<Record<string, number>>((acc, row) => {
    const state = row.cells.find((c) => c.weekStart === plan.thisWeek)?.state ?? "free";
    acc[state] = (acc[state] ?? 0) + 1;
    return acc;
  }, {});
  return (
    <>
      <PageHeader
        title="Weekly plan"
        subtitle="Everyone who works on projects, week by week: what they're on, what's due and what they delivered."
      />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <label>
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
        <button className="btn btn-primary">Filter</button>
        {filters.projectId || filters.managerId || filters.skillId ? (
          <a className="btn" href="/plan">
            Clear
          </a>
        ) : null}
      </form>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold">This week:</span>
        {(["overdue", "at_risk", "on_track", "free"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1">
            <WeekStateBadge state={s} /> {counts[s] ?? 0}
          </span>
        ))}
      </div>
      <Section title={`${plan.rows.length} people`}>
        <PlanGrid weeks={plan.weeks} rows={plan.rows} thisWeek={plan.thisWeek} />
      </Section>
      <p className="text-xs text-muted">
        Free: on no project that week. Overdue: a task due by then is still open. At risk: something due this week or next hasn&apos;t started or is blocked.
      </p>
    </>
  );
}
