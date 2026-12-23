import type { Metadata } from "next";
import Link from "next/link";
import { Empty, Options, PageHeader, Section } from "@/components/ui";
import { ROLE_LABEL, ROLES, SKILL_LEVEL_LABEL, type Role } from "@/lib/constants";
import { formatDay } from "@/lib/dates";
import { allSkills, listPeople } from "@/lib/dal/people";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireViewer();
  const params = await searchParams;
  const role = ROLES.includes(params.role as Role) ? (params.role as Role) : undefined;
  const availability: "free" | "booked" | undefined = params.availability === "free" || params.availability === "booked" ? params.availability : undefined;
  const filters = { q: params.q?.trim() || undefined, skillIds: params.skill ? [params.skill] : undefined, role, availability };
  const [people, skills] = await Promise.all([listPeople(filters), allSkills()]);
  const filtered = Boolean(filters.q || filters.skillIds || role || availability);
  return (
    <>
      <PageHeader title="People" subtitle="Everyone at Blue Peak: what they do, what they know and what they're on." />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <label className="min-w-56">
          <span className="label">Search</span>
          <input className="input" name="q" defaultValue={filters.q ?? ""} placeholder="Name, title, email, location" />
        </label>
        <label>
          <span className="label">Skill</span>
          <select className="input" name="skill" defaultValue={params.skill ?? ""}>
            <Options items={skills} empty="Any skill" />
          </select>
        </label>
        <label>
          <span className="label">Role</span>
          <select className="input" name="role" defaultValue={role ?? ""}>
            <option value="">Any role</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Right now</span>
          <select className="input" name="availability" defaultValue={availability ?? ""}>
            <option value="">Anyone</option>
            <option value="free">On no project</option>
            <option value="booked">On a project</option>
          </select>
        </label>
        <button className="btn btn-primary">Filter</button>
        {filtered ? (
          <Link className="btn" href="/people">
            Clear
          </Link>
        ) : null}
      </form>
      <Section title={`${people.length} ${people.length === 1 ? "person" : "people"}`}>
        {people.length === 0 ? (
          <Empty>Nobody matches.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Title · role</th>
                  <th>Skills</th>
                  <th>On now</th>
                  <th>Free from</th>
                  <th>Reports to</th>
                  <th>Location</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link className="link" href={`/people/${p.id}`}>
                        {p.name}
                      </Link>
                      <div className="text-xs text-muted">{p.email}</div>
                    </td>
                    <td>
                      {p.title ?? "—"}
                      <div className="text-xs text-muted">{ROLE_LABEL[p.role]}</div>
                    </td>
                    <td className="max-w-72">
                      <div className="flex flex-wrap gap-1">
                        {p.skills.map((s) => (
                          <span key={s.skillId} className="badge badge-muted" title={SKILL_LEVEL_LABEL[s.level]}>
                            {s.name}
                            <span className="font-normal">· {SKILL_LEVEL_LABEL[s.level][0]}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>{p.currentProjects.length ? p.currentProjects.map((b) => b.projectName).join(", ") : <span className="badge badge-free">On no project</span>}</td>
                    <td className="whitespace-nowrap">{p.role === "hr" || p.role === "admin" ? "—" : p.freeFrom === null ? "Booked, no end date" : formatDay(p.freeFrom)}</td>
                    <td>{p.reportsToName ?? "—"}</td>
                    <td>{p.location ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
