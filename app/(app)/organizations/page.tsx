import type { Metadata } from "next";
import Link from "next/link";
import { NewOrganizationForm } from "@/components/client-forms";
import { Empty, Kind, LinkIf, PageHeader, Progress, ProjectStatusBadge } from "@/components/ui";
import { COMPANY_NAME } from "@/lib/constants";
import { allProjectsForChart, listOrganizations, openableProjects, projectProgress } from "@/lib/dal/projects";
import { canManageClients } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Clients and projects" };

/** Every client with its projects underneath: the way to any project. */
export default async function OrganizationsPage() {
  const viewer = await requireViewer();
  const [orgs, projects, canOpen] = await Promise.all([listOrganizations(), allProjectsForChart(), openableProjects(viewer)]);
  const progress = await projectProgress(projects.map((p) => p.id));
  const manage = canManageClients(viewer);
  return (
    <>
      <PageHeader title="Clients and projects" subtitle={`The companies ${COMPANY_NAME} works for, and what we're doing for each.`} actions={manage ? <NewOrganizationForm /> : null} />
      {orgs.length === 0 ? (
        <div className="card">
          <Empty>{manage ? "No clients yet. Add the first one to start a project." : "No clients yet."}</Empty>
        </div>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {orgs.map((o) => {
          const theirs = projects.filter((p) => p.organizationId === o.id);
          return (
            <section key={o.id} className="card overflow-hidden">
              <div className="border-b border-line bg-brand-soft px-4 py-3">
                <Kind>Client{o.industry ? ` · ${o.industry}` : ""}</Kind>
                <h2 className="h2">
                  <Link className="hover:text-brand hover:underline" href={`/organizations/${o.id}`}>
                    {o.name}
                  </Link>
                </h2>
                {o.contactName ? <div className="text-sm text-muted">Contact: {o.contactName}</div> : null}
              </div>
              {theirs.length === 0 ? (
                <p className="px-4 py-4 text-sm text-muted">
                  No running projects.{" "}
                  {manage ? (
                    <Link className="link" href={`/organizations/${o.id}`}>
                      Add one
                    </Link>
                  ) : null}
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {theirs.map((p) => {
                    const pr = progress.get(p.id)!;
                    return (
                      <li key={p.id} className="px-4 py-3">
                        <Kind>Project</Kind>
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <LinkIf ok={canOpen(p.id)} href={`/projects/${p.id}`}>
                            {p.name}
                          </LinkIf>
                          {p.status === "active" ? null : <ProjectStatusBadge status={p.status} />}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-muted">
                          <span>Manager: {p.managerName ?? "none yet"}</span>
                          <Progress done={pr.deliverablesDone} total={pr.deliverables} noun="deliverables" />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
