import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditOrganizationForm } from "@/components/client-forms";
import { HealthBadge } from "@/components/health";
import { History } from "@/components/history";
import { ClientChart } from "@/components/org-chart";
import { Empty, FoldedSection, LinkIf, PageHeader, Progress, ProjectStatusBadge, Section } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { ROLE_LABEL } from "@/lib/constants";
import { formatDay } from "@/lib/dates";
import { historyOf } from "@/lib/dal/audit";
import { projectsHealth } from "@/lib/dal/health";
import { allProjectsForChart, getOrganization, openableProjects, projectProgress, projectTeam, visibleProjects, type ProjectRow } from "@/lib/dal/projects";
import type { ProjectHealth } from "@/lib/health";
import { canManageClients, canSeeReports } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Client" };

export default async function OrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  const org = await getOrganization(id).catch((error) => {
    if (error instanceof GuardError) notFound();
    throw error;
  });
  const manage = canManageClients(viewer);
  // Everyone sees the client's projects by name (the org chart); details open only where they may.
  const [projects, canOpen, history] = await Promise.all([
    manage ? visibleProjects(viewer, { organizationId: id, includeClosed: true }) : allProjectsForChart().then((all) => all.filter((p) => p.organizationId === id)),
    openableProjects(viewer),
    manage ? historyOf("organization", id) : Promise.resolve([]),
  ]);
  const ids = projects.map((p) => p.id);
  // Finished projects only ever pile up, so they are folded under the running ones.
  const running = projects.filter((p) => p.status !== "closed");
  const finished = projects.filter((p) => p.status === "closed");
  const [progress, teams, health] = await Promise.all([projectProgress(ids), projectTeam(ids), canSeeReports(viewer) ? projectsHealth(running) : new Map<string, ProjectHealth>()]);
  const branches = running.map((p) => ({
    projectId: p.id,
    projectName: p.name,
    manager: p.managerId ? { id: p.managerId, name: p.managerName ?? "", role: p.managerTitle ?? ROLE_LABEL.manager } : null,
    team: (teams.get(p.id) ?? []).filter((m) => m.current).map((m) => ({ id: m.userId, name: m.name, role: m.title ?? ROLE_LABEL.staff })),
  }));
  const table = (rows: ProjectRow[]) => (
    <table className="table table-stack">
      <thead>
        <tr>
          <th>Project</th>
          <th>Manager</th>
          <th>Dates</th>
          <th>Team</th>
          <th>Progress</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => {
          const pr = progress.get(p.id)!;
          const size = (teams.get(p.id) ?? []).filter((m) => m.current).length;
          return (
            <tr key={p.id}>
              <td>
                <LinkIf ok={canOpen(p.id)} href={`/projects/${p.id}`} className="link-project">
                  {p.name}
                </LinkIf>
              </td>
              <td data-label="Manager">{p.managerName ?? "None yet"}</td>
              <td data-label="Dates" className="whitespace-nowrap">
                {formatDay(p.startDate)} – {p.endDate ? formatDay(p.endDate) : "open"}
              </td>
              <td data-label="Team" className="whitespace-nowrap">
                {size === 0 ? "Nobody yet" : `${size} ${size === 1 ? "person" : "people"}`}
              </td>
              <td data-label="Progress">
                <Progress done={pr.deliverablesDone} total={pr.deliverables} noun="deliverables" />
              </td>
              <td data-label="Status">
                {health.has(p.id) ? <HealthBadge health={health.get(p.id)!.health} /> : <ProjectStatusBadge status={p.status} />}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/organizations", label: "Clients" }]}
        kind="Client"
        title={org.name}
        subtitle={
          <>
            {org.industry}
            {org.contactName ? (
              <div>
                Contact: {org.contactName}
                {org.contactEmail ? (
                  <>
                    {" · "}
                    <a className="link" href={`mailto:${org.contactEmail}`}>
                      {org.contactEmail}
                    </a>
                  </>
                ) : null}
              </div>
            ) : null}
          </>
        }
        actions={
          manage ? (
            <>
              <EditOrganizationForm org={org} />
              <Link className="btn btn-primary" href={`/organizations/${id}/new-project`}>
                Add project
              </Link>
            </>
          ) : null
        }
      />
      <ClientChart client={org} branches={branches} />
      {org.notes ? <p className="card card-pad mb-6 whitespace-pre-wrap">{org.notes}</p> : null}
      <Section title={running.length ? `Projects (${running.length})` : "Projects"}>
        {running.length === 0 ? (
          <Empty>{manage && !finished.length ? "No projects yet. Add the first one above." : "No running projects."}</Empty>
        ) : (
          table(running)
        )}
      </Section>
      {finished.length ? <FoldedSection title={`Finished projects (${finished.length})`}>{table(finished)}</FoldedSection> : null}
      {manage ? (
        <FoldedSection title="History">
          <History rows={history} />
        </FoldedSection>
      ) : null}
    </>
  );
}
