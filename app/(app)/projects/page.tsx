import { ArrowDown, ArrowUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Empty, FoldedSection, LinkIf, PageHeader, Progress, ProjectStatusBadge, Section, Views } from "@/components/ui";
import { listProjects, openableProjects, projectProgress } from "@/lib/dal/projects";
import { getScope } from "@/lib/dal/scope";
import { plural } from "@/lib/health";
import { canManageClients } from "@/lib/permissions";
import { PROJECT_SORTS, sortFrom, sortProjects } from "@/lib/project-sort";
import { inScope } from "@/lib/scope";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Projects" };

/** Every project in one table: who leads it, for which client, and how far it is. */
export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ sort?: string; dir?: string }> }) {
  const viewer = await requireViewer();
  const params = await searchParams;
  const { clientId, clientName } = await getScope(viewer);
  // All of the picked client's projects, also when one of them is picked: this is the list to see them in.
  const sorts = PROJECT_SORTS.filter((s) => !clientId || s.key !== "client");
  const sort = sorts.find((s) => s.key === sortFrom(params.sort))?.key ?? "name";
  const dir = params.dir === "desc" ? "desc" : "asc";
  const [every, canOpen] = await Promise.all([listProjects(viewer), openableProjects(viewer)]);
  const all = every.filter(inScope({ clientId, projectId: null }));
  const progress = await projectProgress(all.map((p) => p.id));
  const projects = sortProjects(all, sort, dir);
  const Arrow = dir === "asc" ? ArrowUp : ArrowDown;
  const ariaSort = (key: string) => (key === sort ? (dir === "asc" ? "ascending" : "descending") : undefined);
  // Finished projects only ever pile up, so they are folded under the running ones.
  const running = projects.filter((p) => p.status !== "closed");
  const finished = projects.filter((p) => p.status === "closed");
  const table = (rows: typeof projects) => (
    <table className="table table-stack">
      <thead>
        <tr>
          <th aria-sort={ariaSort("name")}>Project</th>
          <th aria-sort={ariaSort("manager")}>Manager</th>
          {clientId ? null : <th aria-sort={ariaSort("client")}>Client</th>}
          <th aria-sort={ariaSort("status")}>Status</th>
          <th>Deliverables</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => {
          const pr = progress.get(p.id)!;
          return (
            <tr key={p.id}>
              <td>
                <LinkIf ok={canOpen(p.id)} href={`/projects/${p.id}`} className="link-project">
                  {p.name}
                </LinkIf>
              </td>
              <td data-label="Manager">{p.managerName ?? <span className="text-muted">None yet</span>}</td>
              {clientId ? null : (
                <td data-label="Client">
                  <Link className="hover:text-brand hover:underline" href={`/organizations/${p.organizationId}`}>
                    {p.organizationName}
                  </Link>
                </td>
              )}
              <td data-label="Status">
                <ProjectStatusBadge status={p.status} />
              </td>
              <td data-label="Deliverables">
                <Progress done={pr.deliverablesDone} total={pr.deliverables} noun="deliverables" />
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
        kind={clientName ?? undefined}
        title="Projects"
        subtitle={clientId ? "Who leads each project, and how far it is." : "Who leads each project, which client it is for, and how far it is."}
        actions={
          clientId && canManageClients(viewer) ? (
            <Link className="btn btn-primary" href={`/organizations/${clientId}/new-project`}>
              Add project
            </Link>
          ) : null
        }
      />
      <Section
        title={plural(running.length, "running project")}
        actions={
          <>
            <span className="text-sm text-muted">Sort by</span>
            {/* Choosing the current one again turns the order round. */}
            <Views
              label="Sort by"
              items={sorts.map(({ key, label }) => ({
                href: `/projects?sort=${key}${key === sort && dir === "asc" ? "&dir=desc" : ""}`,
                label:
                  key === sort ? (
                    <>
                      {label}
                      <Arrow aria-label={dir === "asc" ? "ascending" : "descending"} size={16} className="ml-1" />
                    </>
                  ) : (
                    label
                  ),
                active: key === sort,
              }))}
            />
          </>
        }
      >
        {running.length === 0 ? (
          <Empty>{finished.length ? "No running projects." : clientName ? `${clientName} has no projects yet.` : "No projects yet. HR adds them from a client's page."}</Empty>
        ) : (
          table(running)
        )}
      </Section>
      {finished.length ? <FoldedSection title={`Finished projects (${finished.length})`}>{table(finished)}</FoldedSection> : null}
    </>
  );
}
