import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Empty, Kind, LinkIf, PageHeader, Views } from "@/components/ui";
import { COMPANY_NAME } from "@/lib/constants";
import { listPeople, type PersonRow } from "@/lib/dal/people";
import { allProjectsForChart, openableProjects, projectTeam } from "@/lib/dal/projects";
import type { Viewer } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Org chart" };

/** Client → project → manager → team, as the client described it; plus who reports to whom inside Bluepeak. */
export default async function OrgChartPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const viewer = await requireViewer();
  const { view } = await searchParams;
  const reporting = view === "reporting";
  return (
    <>
      <PageHeader
        title="Org chart"
        subtitle={reporting ? `Who reports to whom inside ${COMPANY_NAME}.` : "Each client, its projects, and who is on them."}
        actions={
          <Views
            label="Chart"
            items={[
              { href: "/org-chart", label: "By client", active: !reporting },
              { href: "/org-chart?view=reporting", label: "Reporting lines", active: reporting },
            ]}
          />
        }
      />
      {reporting ? <ReportingLines /> : <ByClient viewer={viewer} />}
    </>
  );
}

const personLink = "font-semibold hover:text-brand hover:underline";

async function ByClient({ viewer }: { viewer: Viewer }) {
  const projects = await allProjectsForChart();
  const [teams, canOpen] = await Promise.all([projectTeam(projects.map((p) => p.id)), openableProjects(viewer)]);
  const orgs = [...new Map(projects.map((p) => [p.organizationId, p.organizationName])).entries()];
  if (orgs.length === 0) {
    return (
      <div className="card">
        <Empty>No running projects.</Empty>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {orgs.map(([orgId, orgName]) => (
        <section key={orgId} className="card overflow-hidden">
          <div className="flex items-center gap-4 border-b border-line px-4 py-3">
            <Image src="/bluepeak-symbol.svg" alt="" width={28} height={28} unoptimized className="shrink-0" />
            <div className="min-w-0">
              <Kind>Client</Kind>
              <h2 className="h2">
                <Link href={`/organizations/${orgId}`} className="hover:text-brand hover:underline">
                  {orgName}
                </Link>
              </h2>
            </div>
          </div>
          <div className="divide-y divide-line">
            {projects
              .filter((p) => p.organizationId === orgId)
              .map((p) => {
                const team = (teams.get(p.id) ?? []).filter((m) => m.current);
                return (
                  <div key={p.id} className="grid gap-x-8 gap-y-3 p-4 md:grid-cols-[1fr_12rem_2fr]">
                    <div>
                      <Kind>Project</Kind>
                      <LinkIf ok={canOpen(p.id)} href={`/projects/${p.id}`} className="link-project">
                        {p.name}
                      </LinkIf>
                    </div>
                    <div>
                      <Kind>Manager</Kind>
                      {p.managerId ? (
                        <Link className={personLink} href={`/people/${p.managerId}`}>
                          {p.managerName}
                        </Link>
                      ) : (
                        <span className="text-muted">None yet</span>
                      )}
                    </div>
                    <div>
                      <Kind>Team{team.length ? ` (${team.length})` : ""}</Kind>
                      {team.length === 0 ? <span className="text-muted">Nobody yet</span> : null}
                      <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                        {team.map((m) => (
                          <li key={m.assignmentId}>
                            <Link className={personLink} href={`/people/${m.userId}`}>
                              {m.name}
                            </Link>
                            <span className="block text-sm text-muted">{m.title}</span>
                          </li>
                        ))}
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
  const known = new Set(people.map((p) => p.id));
  const byBoss = new Map<string | null, PersonRow[]>();
  for (const p of people) {
    const key = p.reportsToId && known.has(p.reportsToId) ? p.reportsToId : null;
    byBoss.set(key, [...(byBoss.get(key) ?? []), p]);
  }
  const name = (p: PersonRow) => (
    <>
      <Link className={personLink} href={`/people/${p.id}`}>
        {p.name}
      </Link>
      <span className="block text-sm text-muted">{p.title}</span>
    </>
  );
  /** Below the second level: plain nested lists. */
  const branch = (bossId: string, depth: number): React.ReactNode => {
    const reports = byBoss.get(bossId) ?? [];
    if (reports.length === 0 || depth > 8) return null;
    return (
      <ul className="space-y-2">
        {reports.map((p) => (
          <li key={p.id}>
            {name(p)}
            {byBoss.has(p.id) ? <div className="mt-2 border-l border-line pl-4">{branch(p.id, depth + 1)}</div> : null}
          </li>
        ))}
      </ul>
    );
  };
  const tops = byBoss.get(null) ?? [];
  const alone = tops.filter((p) => !byBoss.has(p.id));
  return (
    <div className="space-y-6">
      {tops
        .filter((p) => byBoss.has(p.id))
        .map((top) => (
          <section key={top.id} className="card overflow-hidden">
            <div className="border-b border-line px-4 py-3">{name(top)}</div>
            <ul className="grid gap-x-8 gap-y-6 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {byBoss.get(top.id)!.map((p) => (
                <li key={p.id}>
                  {name(p)}
                  {byBoss.has(p.id) ? <div className="mt-2 border-l-2 border-glacier pl-4">{branch(p.id, 2)}</div> : null}
                </li>
              ))}
            </ul>
          </section>
        ))}
      {alone.length ? (
        <section className="card overflow-hidden">
          <div className="border-b border-line px-4 py-3 font-semibold">Report to nobody</div>
          <ul className="grid gap-x-8 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {alone.map((p) => (
              <li key={p.id}>{name(p)}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
