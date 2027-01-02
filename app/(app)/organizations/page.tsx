import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { NewOrganizationForm } from "@/components/client-forms";
import { LiveFilters } from "@/components/live-search";
import { ProjectsMenu } from "@/components/projects-menu";
import { Empty, PageHeader } from "@/components/ui";
import { COMPANY_NAME } from "@/lib/constants";
import { allProjectsForChart, listOrganizations, openableProjects } from "@/lib/dal/projects";
import { plural } from "@/lib/health";
import { canManageClients } from "@/lib/permissions";
import { matches } from "@/lib/scope";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Clients" };

/** Every client in one list: its running projects in a drop-down, and who leads them. The client's page has its chart. */
export default async function OrganizationsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const viewer = await requireViewer();
  const { q } = await searchParams;
  const typed = typeof q === "string" ? q.trim() : "";
  const [orgs, projects, canOpen] = await Promise.all([listOrganizations(), allProjectsForChart(), openableProjects(viewer)]);
  const manage = canManageClients(viewer);
  const clients = orgs
    .filter((o) => matches(typed, o.name))
    .map((o) => {
      const running = projects.filter((p) => p.organizationId === o.id);
      const managers = new Map(running.flatMap((p) => (p.managerId ? [[p.managerId, p.managerName]] : [])));
      return { id: o.id, name: o.name, running, managers: [...managers] };
    });
  return (
    <>
      <PageHeader title="Clients" subtitle={`The companies ${COMPANY_NAME} works for, their projects and who leads them.`} actions={manage ? <NewOrganizationForm /> : null} />
      <LiveFilters text={{ value: typed, label: "Search", placeholder: "Client name" }} filtered={typed !== ""} filters={null}>
        <h2 role="status" className="card mb-4 w-fit px-4 py-2 font-sans text-sm font-normal text-muted">
          {plural(clients.length, "client")}
        </h2>
        <div className="card">
          {clients.length === 0 ? (
            <Empty>{typed ? "No client has that name." : manage ? "No clients yet. Add the first one to start a project." : "No clients yet."}</Empty>
          ) : (
            <table className="table table-stack">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Projects</th>
                  <th>Manager</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((o) => (
                  <tr key={o.id} className="*:align-middle">
                    <td>
                      <span className="flex items-center gap-3">
                        <Image src="/bluepeak-symbol.svg" alt="" width={28} height={28} unoptimized className="shrink-0" />
                        <Link className="text-base font-semibold hover:text-brand hover:underline" href={`/organizations/${o.id}`}>
                          {o.name}
                        </Link>
                      </span>
                    </td>
                    <td data-label="Projects">
                      {o.running.length ? (
                        <ProjectsMenu client={o.name} projects={o.running.map((p) => ({ id: p.id, name: p.name, managerName: p.managerName, open: canOpen(p.id) }))} />
                      ) : (
                        <span className="text-muted">None running</span>
                      )}
                    </td>
                    <td data-label="Manager">
                      {o.managers.length ? (
                        <span>
                          {o.managers.map(([id, name]) => (
                            <Link key={id} className="block hover:text-brand hover:underline" href={`/people/${id}`}>
                              {name}
                            </Link>
                          ))}
                        </span>
                      ) : (
                        <span className="text-muted">None yet</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </LiveFilters>
    </>
  );
}
