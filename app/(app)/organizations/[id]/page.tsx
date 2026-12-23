import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditOrganizationForm, NewProjectForm } from "@/components/client-forms";
import { History } from "@/components/history";
import { Empty, PageHeader, Progress, ProjectStatusBadge, Section } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { formatDay, today } from "@/lib/dates";
import { historyOf } from "@/lib/dal/audit";
import { allProjectsForChart, getOrganization, managers, projectProgress, projectTeam, visibleProjects } from "@/lib/dal/projects";
import { canManageClients } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Organization" };

export default async function OrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  const org = await getOrganization(id).catch((error) => {
    if (error instanceof GuardError) notFound();
    throw error;
  });
  const manage = canManageClients(viewer);
  const [mine, all, managerList, history] = await Promise.all([
    visibleProjects(viewer, { organizationId: id, includeClosed: manage }),
    allProjectsForChart(),
    manage ? managers() : Promise.resolve([]),
    manage ? historyOf("organization", id) : Promise.resolve([]),
  ]);
  const openable = new Set(mine.map((p) => p.id));
  // Everyone sees the organization's projects by name (the org chart); details open only where they may.
  const projects = manage ? mine : all.filter((p) => p.organizationId === id);
  const ids = projects.map((p) => p.id);
  const [progress, teams] = await Promise.all([projectProgress(ids), projectTeam(ids)]);
  return (
    <>
      <PageHeader
        back={{ href: "/organizations", label: "Organizations" }}
        title={org.name}
        subtitle={[org.industry, org.contactName && `Contact: ${org.contactName}${org.contactEmail ? ` (${org.contactEmail})` : ""}`].filter(Boolean).join(" · ") || undefined}
      />
      {org.notes ? <p className="mb-4 max-w-3xl text-sm whitespace-pre-wrap">{org.notes}</p> : null}
      {manage ? (
        <div className="mb-5 flex flex-wrap gap-2">
          <NewProjectForm organizationId={id} managers={managerList} defaultStart={today()} />
          <EditOrganizationForm org={org} />
        </div>
      ) : null}
      <Section title="Projects">
        {projects.length === 0 ? (
          <Empty>No projects yet.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Manager</th>
                <th>Dates</th>
                <th>Team</th>
                <th>Deliverables</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const pr = progress.get(p.id)!;
                return (
                  <tr key={p.id}>
                    <td>
                      {openable.has(p.id) ? (
                        <Link className="link" href={`/projects/${p.id}`}>
                          {p.name}
                        </Link>
                      ) : (
                        <span className="font-semibold">{p.name}</span>
                      )}
                    </td>
                    <td>{p.managerName ?? "—"}</td>
                    <td className="whitespace-nowrap">
                      {formatDay(p.startDate)} – {p.endDate ? formatDay(p.endDate) : "open"}
                    </td>
                    <td>{(teams.get(p.id) ?? []).filter((m) => m.current).length}</td>
                    <td>
                      <Progress done={pr.deliverablesDone} total={pr.deliverables} />
                    </td>
                    <td>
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
        <Section title="History">
          <History rows={history} />
        </Section>
      ) : null}
    </>
  );
}
