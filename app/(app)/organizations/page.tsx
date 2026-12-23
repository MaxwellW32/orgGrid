import type { Metadata } from "next";
import Link from "next/link";
import { NewOrganizationForm } from "@/components/client-forms";
import { Empty, PageHeader, Section } from "@/components/ui";
import { listOrganizations } from "@/lib/dal/projects";
import { canManageClients } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Organizations" };

export default async function OrganizationsPage() {
  const viewer = await requireViewer();
  const orgs = await listOrganizations();
  return (
    <>
      <PageHeader title="Organizations" subtitle="The clients Blue Peak works for. HR and admins add them and their projects." />
      {canManageClients(viewer) ? (
        <div className="mb-5">
          <NewOrganizationForm />
        </div>
      ) : null}
      <Section title={`${orgs.length} organizations`}>
        {orgs.length === 0 ? (
          <Empty>No organizations yet.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Organization</th>
                <th>Industry</th>
                <th>Contact</th>
                <th>Running projects</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link className="link" href={`/organizations/${o.id}`}>
                      {o.name}
                    </Link>
                  </td>
                  <td>{o.industry ?? "—"}</td>
                  <td>
                    {o.contactName ?? "—"}
                    {o.contactEmail ? <div className="text-xs text-muted">{o.contactEmail}</div> : null}
                  </td>
                  <td>{o.projects}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </>
  );
}
