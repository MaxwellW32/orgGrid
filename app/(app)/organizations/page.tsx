import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { NewOrganizationForm } from "@/components/client-forms";
import { Empty, Kind, PageHeader } from "@/components/ui";
import { COMPANY_NAME } from "@/lib/constants";
import { allProjectsForChart, listOrganizations, openableProjects } from "@/lib/dal/projects";
import { plural } from "@/lib/health";
import { cutOff } from "@/lib/lists";
import { canManageClients, navFor } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Clients" };

const PROJECTS_SHOWN = 3;
const BUBBLE = "inline-flex max-w-full items-center rounded-full border px-3 py-1 text-sm font-semibold pointer-coarse:min-h-11";

/** Every client as a tile of the same height, with a few of its running projects. The rest, and how far each is: the client's page. */
export default async function OrganizationsPage() {
  const viewer = await requireViewer();
  const [orgs, projects, canOpen] = await Promise.all([listOrganizations(), allProjectsForChart(), openableProjects(viewer)]);
  const manage = canManageClients(viewer);
  const inMenu = navFor(viewer).some((item) => item.href === "/organizations");
  const clients = orgs.map((o) => {
    const running = projects.filter((p) => p.organizationId === o.id);
    return { ...o, count: running.length, ...cutOff(running, PROJECTS_SHOWN) };
  });
  return (
    <>
      <PageHeader
        up={inMenu ? undefined : { href: "/home", label: "Home" }}
        title="Clients"
        subtitle={`The companies ${COMPANY_NAME} works for, and their projects.`}
        actions={manage ? <NewOrganizationForm /> : null}
      />
      {orgs.length === 0 ? (
        <div className="card">
          <Empty>{manage ? "No clients yet. Add the first one to start a project." : "No clients yet."}</Empty>
        </div>
      ) : null}
      <ul className="grid gap-4 md:auto-rows-fr md:grid-cols-2 xl:grid-cols-3">
        {clients.map((o) => (
          <li key={o.id} className="card flex flex-col p-5">
            <Image src="/bluepeak-symbol.svg" alt="" width={28} height={28} unoptimized className="mb-4" />
            <Kind>Client{o.industry ? ` · ${o.industry}` : ""}</Kind>
            <h2 className="h2">
              <Link className="hover:text-brand hover:underline" href={`/organizations/${o.id}`}>
                {o.name}
              </Link>
            </h2>
            {o.contactName ? <div className="text-sm text-muted">Contact: {o.contactName}</div> : null}
            <div className="mt-4 border-t border-line pt-3">
              {o.count === 0 ? (
                <p className="text-sm text-muted">
                  No running projects.{" "}
                  {manage ? (
                    <Link className="link" href={`/organizations/${o.id}/new-project`}>
                      Add one
                    </Link>
                  ) : null}
                </p>
              ) : (
                <>
                  <Kind>{plural(o.count, "project")}</Kind>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {o.shown.map((p) => (
                      <li key={p.id} className="max-w-full">
                        {canOpen(p.id) ? (
                          <Link href={`/projects/${p.id}`} className={`${BUBBLE} border-line text-brand-strong hover:border-brand hover:text-brand`}>
                            <span className="truncate">{p.name}</span>
                          </Link>
                        ) : (
                          <span className={`${BUBBLE} border-line`}>
                            <span className="truncate">{p.name}</span>
                          </span>
                        )}
                      </li>
                    ))}
                    {o.rest.length ? (
                      <li>
                        <Link href={`/organizations/${o.id}`} aria-label={`${o.rest.length} more projects for ${o.name}`} className={`${BUBBLE} border-transparent bg-brand-soft text-brand-strong hover:border-brand`}>
                          +{o.rest.length} more
                        </Link>
                      </li>
                    ) : null}
                  </ul>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
