import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NewPersonForm } from "@/components/client-forms";
import { FilterBar, PageHeader, Section } from "@/components/ui";
import { aiEngine } from "@/lib/ai/engine";
import { ROLE_LABEL } from "@/lib/constants";
import { listPeople, peopleOptions } from "@/lib/dal/people";
import { canAdminister } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await requireViewer();
  if (!canAdminister(viewer)) notFound();
  const q = (await searchParams).q?.trim() || undefined;
  const [people, options] = await Promise.all([listPeople({ includeInactive: true, q }), peopleOptions()]);
  const ai = aiEngine();
  const left = people.filter((p) => !p.active).length;
  return (
    <>
      <PageHeader
        title="Admin"
        subtitle="Who can sign in, and what they can do. People use Google or an email link at the address you give them."
        actions={
          <>
            <Link className="btn" href="/admin/skills">
              Skills list
            </Link>
            <Link className="btn" href="/admin/audit">
              Change history
            </Link>
            <NewPersonForm people={options} />
          </>
        }
      />
      <FilterBar clearHref={q ? "/admin" : null}>
        <label className="col-span-2 sm:min-w-64">
          <span className="label">Search</span>
          <input className="input" type="search" name="q" defaultValue={q ?? ""} placeholder="Name, title, email, place" />
        </label>
      </FilterBar>
      <Section title={`${people.length - left} ${people.length - left === 1 ? "person" : "people"}${left ? `, ${left} left the company` : ""}`}>
        <table className="table table-stack">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Reports to</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link className="link" href={`/people/${p.id}`}>
                    {p.name}
                  </Link>{" "}
                  {p.active ? null : <span className="badge badge-muted">Left</span>}
                  <div className="text-xs text-muted">{p.title}</div>
                </td>
                <td data-label="Email" className="break-all">
                  {p.email}
                </td>
                <td data-label="Role">{ROLE_LABEL[p.role]}</td>
                <td data-label="Reports to">{p.reportsToName ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      {/* Which of the two ways is on, for whoever sets the app up (lib/ai/engine.ts). */}
      <p className="card card-pad text-sm text-muted">
        <strong className="text-ink">AI suggestions:</strong> {ai === null ? "off. Projects are planned by hand." : ai.via === "local" ? `on, through Claude on this computer (${ai.model}). For trying out only.` : `on, through Anthropic's API (${ai.model}).`}
      </p>
    </>
  );
}
