import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { listPeople } from "@/lib/dal/people";
import { allProjectsForChart, projectTeam } from "@/lib/dal/projects";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Org chart" };

/** Organization → project → manager → team, as the client described it; plus who reports to whom inside Blue Peak. */
export default async function OrgChartPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requireViewer();
  const { view } = await searchParams;
  const reporting = view === "reporting";
  return (
    <>
      <PageHeader
        title="Org chart"
        subtitle={reporting ? "Who reports to whom inside PlanHR." : "Every client organization, its projects, their managers and teams."}
        actions={
          <div className="flex gap-1 rounded-md border border-line bg-surface p-0.5">
            <Link className={`btn btn-sm border-0 ${reporting ? "" : "btn-primary"}`} href="/org-chart">
              By client
            </Link>
            <Link className={`btn btn-sm border-0 ${reporting ? "btn-primary" : ""}`} href="/org-chart?view=reporting">
              Reporting lines
            </Link>
          </div>
        }
      />
      {reporting ? <ReportingLines /> : <ByClient />}
    </>
  );
}

async function ByClient() {
  const projects = await allProjectsForChart();
  const teams = await projectTeam(projects.map((p) => p.id));
  const orgs = [...new Map(projects.map((p) => [p.organizationId, p.organizationName])).entries()];
  if (orgs.length === 0) return <Empty>No active projects.</Empty>;
  return (
    <div className="space-y-4">
      {orgs.map(([orgId, orgName]) => (
        <section key={orgId} className="card card-pad">
          <Link href={`/organizations/${orgId}`} className="text-lg font-bold hover:underline">
            {orgName}
          </Link>
          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {projects
              .filter((p) => p.organizationId === orgId)
              .map((p) => {
                const team = (teams.get(p.id) ?? []).filter((m) => m.current);
                return (
                  <div key={p.id} className="rounded-md border border-line p-3">
                    <div className="text-sm font-bold">{p.name}</div>
                    <div className="mt-2 border-l-2 border-[#0A1033] pl-3">
                      <div className="text-sm">
                        <span className="badge badge-brand">Manager</span>{" "}
                        {p.managerId ? (
                          <Link className="link" href={`/people/${p.managerId}`}>
                            {p.managerName}
                          </Link>
                        ) : (
                          <span className="text-muted">none yet</span>
                        )}
                      </div>
                      <ul className="mt-1 space-y-0.5 border-l border-line pl-3 text-sm">
                        {team.map((m) => (
                          <li key={m.assignmentId}>
                            <Link className="hover:underline" href={`/people/${m.userId}`}>
                              {m.name}
                            </Link>{" "}
                            <span className="text-xs text-muted">{m.title}</span>
                          </li>
                        ))}
                        {team.length === 0 ? <li className="text-xs text-muted">No team yet</li> : null}
                      </ul>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}

async function ReportingLines() {
  const people = await listPeople();
  const byBoss = new Map<string | null, typeof people>();
  for (const p of people) {
    const key = p.reportsToId && people.some((x) => x.id === p.reportsToId) ? p.reportsToId : null;
    byBoss.set(key, [...(byBoss.get(key) ?? []), p]);
  }
  const render = (bossId: string | null, depth: number): React.ReactNode => {
    const reports = byBoss.get(bossId) ?? [];
    if (reports.length === 0 || depth > 8) return null;
    return (
      <ul className={depth ? "mt-1 space-y-1 border-l border-line pl-4" : "space-y-2"}>
        {reports.map((p) => (
          <li key={p.id} className="text-sm">
            <Link className="link" href={`/people/${p.id}`}>
              {p.name}
            </Link>{" "}
            <span className="text-xs text-muted">{p.title}</span>
            {render(p.id, depth + 1)}
          </li>
        ))}
      </ul>
    );
  };
  return <div className="card card-pad">{render(null, 0)}</div>;
}
