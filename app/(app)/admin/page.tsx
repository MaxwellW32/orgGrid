import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NewPersonForm } from "@/components/client-forms";
import { PageHeader, Section } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/constants";
import { listPeople, peopleOptions } from "@/lib/dal/people";
import { canAdminister } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage() {
  const viewer = await requireViewer();
  if (!canAdminister(viewer)) notFound();
  const [people, options] = await Promise.all([listPeople({ includeInactive: true }), peopleOptions()]);
  return (
    <>
      <PageHeader
        title="Admin"
        subtitle="Logins, roles and reporting lines. A person signs in with Google or an email link at the address you give them."
        actions={
          <>
            <Link className="btn" href="/admin/skills">
              Skills catalogue
            </Link>
            <Link className="btn" href="/admin/audit">
              Audit log
            </Link>
          </>
        }
      />
      <div className="mb-5">
        <NewPersonForm people={options} />
      </div>
      <Section title={`${people.filter((p) => p.active).length} active · ${people.filter((p) => !p.active).length} left`}>
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Reports to</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className={p.active ? "" : "opacity-60"}>
                  <td>
                    <Link className="link" href={`/people/${p.id}`}>
                      {p.name}
                    </Link>
                    <div className="text-xs text-muted">{p.title}</div>
                  </td>
                  <td>{p.email}</td>
                  <td>{ROLE_LABEL[p.role]}</td>
                  <td>{p.reportsToName ?? "—"}</td>
                  <td>{p.active ? <span className="badge badge-ok">Active</span> : <span className="badge badge-muted">Left</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
