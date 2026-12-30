import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditOrganizationForm, NewProjectForm } from "@/components/client-forms";
import { History } from "@/components/history";
import { Empty, FoldedSection, LinkIf, PageHeader, Progress, ProjectStatusBadge, Section } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { formatDay, today } from "@/lib/dates";
import { historyOf } from "@/lib/dal/audit";
import { allProjectsForChart, getOrganization, managers, openableProjects, projectProgress, projectTeam, visibleProjects } from "@/lib/dal/projects";
import { canManageClients } from "@/lib/permissions";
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
  const [projects, canOpen, managerList, history] = await Promise.all([
    manage ? visibleProjects(viewer, { organizationId: id, includeClosed: true }) : allProjectsForChart().then((all) => all.filter((p) => p.organizationId === id)),
    openableProjects(viewer),
    manage ? managers() : Promise.resolve([]),
    manage ? historyOf("organization", id) : Promise.resolve([]),
  ]);
  const ids = projects.map((p) => p.id);
  const [progress, teams] = await Promise.all([projectProgress(ids), projectTeam(ids)]);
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
              <NewProjectForm organizationId={id} clientName={org.name} managers={managerList} defaultStart={today()} />
            </>
          ) : null
        }
      />
      {org.notes ? <p className="card card-pad mb-6 whitespace-pre-wrap">{org.notes}</p> : null}
      <Section title="Projects">
        {projects.length === 0 ? (
          <Empty>{manage ? "No projects yet. Add the first one above." : "No running projects."}</Empty>
        ) : (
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
              {projects.map((p) => {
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
                      <ProjectStatusBadge status={p.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Section>
      {manage ? (
        <FoldedSection title="History">
          <History rows={history} />
        </FoldedSection>
      ) : null}
    </>
  );
}
