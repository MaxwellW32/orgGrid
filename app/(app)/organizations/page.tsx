import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { NewOrganizationForm } from "@/components/client-forms";
import { Empty, Kind, LinkIf, PageHeader } from "@/components/ui";
import { COMPANY_NAME } from "@/lib/constants";
import { allProjectsForChart, listOrganizations, openableProjects } from "@/lib/dal/projects";
import { canManageClients } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Clients" };

/**
 * Two columns of about the same height, so cards of different heights leave no gaps: the tallest go first, each to the
 * shorter column, then each column is put back in name order. `order` is the card's place in the whole list.
 */
function inColumns<T>(cards: T[], rows: (card: T) => number): { card: T; order: number }[][] {
  const columns = [0, 1].map(() => ({ height: 0, cards: [] as { card: T; order: number }[] }));
  const tallestFirst = cards.map((card, order) => ({ card, order })).sort((a, b) => rows(b.card) - rows(a.card) || a.order - b.order);
  for (const item of tallestFirst) {
    const column = columns[0].height <= columns[1].height ? columns[0] : columns[1];
    column.cards.push(item);
    // The top of a card is a little over two project rows high.
    column.height += 2.3 + rows(item.card);
  }
  return columns.map((c) => c.cards.sort((a, b) => a.order - b.order));
}

/** Every client with the names of its running projects. How far each project is: the Projects page. */
export default async function OrganizationsPage() {
  const viewer = await requireViewer();
  const [orgs, projects, canOpen] = await Promise.all([listOrganizations(), allProjectsForChart(), openableProjects(viewer)]);
  const manage = canManageClients(viewer);
  const running = (id: string) => projects.filter((p) => p.organizationId === id);
  const columns = inColumns(orgs, (o) => Math.max(1, running(o.id).length));
  return (
    <>
      <PageHeader title="Clients" subtitle={`The companies ${COMPANY_NAME} works for, and their projects.`} actions={manage ? <NewOrganizationForm /> : null} />
      {orgs.length === 0 ? (
        <div className="card">
          <Empty>{manage ? "No clients yet. Add the first one to start a project." : "No clients yet."}</Empty>
        </div>
      ) : null}
      {/* On a phone the columns dissolve into one list, in name order. The last card fills its column, so both end level. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2">
        {columns.map((column, i) => (
          <div key={i} className="contents lg:flex lg:flex-col lg:gap-4">
            {column.map(({ card: o, order }) => {
              const theirs = running(o.id);
              return (
                <section key={o.id} style={{ order }} className="card overflow-hidden lg:last:grow">
                  <div className="border-b border-line p-5">
                    <Image src="/bluepeak-symbol.svg" alt="" width={28} height={28} unoptimized className="mb-5" />
                    <Kind>Client{o.industry ? ` · ${o.industry}` : ""}</Kind>
                    <h2 className="h2">
                      <Link className="hover:text-brand hover:underline" href={`/organizations/${o.id}`}>
                        {o.name}
                      </Link>
                    </h2>
                    {o.contactName ? <div className="text-sm text-muted">Contact: {o.contactName}</div> : null}
                  </div>
                  {theirs.length === 0 ? (
                    <p className="px-5 py-4 text-sm text-muted">
                      No running projects.{" "}
                      {manage ? (
                        <Link className="link" href={`/organizations/${o.id}`}>
                          Add one
                        </Link>
                      ) : null}
                    </p>
                  ) : (
                    <ul className="divide-y divide-line">
                      {theirs.map((p) => (
                        <li key={p.id} className="px-5 py-3">
                          <Kind>Project</Kind>
                          <LinkIf ok={canOpen(p.id)} href={`/projects/${p.id}`} className="link-project">
                            {p.name}
                          </LinkIf>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
