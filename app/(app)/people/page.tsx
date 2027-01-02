import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { LiveFilters } from "@/components/live-search";
import { Empty, Options, PageHeader } from "@/components/ui";
import { COMPANY_NAME, ROLE_LABEL, ROLES, SKILL_LEVEL_LABEL, type Role } from "@/lib/constants";
import { allSkills, listPeople, type PersonRow } from "@/lib/dal/people";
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
      <PageHeader title="People" subtitle={`Everyone at ${COMPANY_NAME} and what they know.`} actions={<Link className="btn" href="/org-chart">Reporting lines</Link>} />
      <LiveFilters
        text={{ value: filters.q ?? "", label: "Search", placeholder: "Name, title, skill, email or place" }}
        filtered={filtered}
        filters={
          <>
            <label>
              <span className="label">Skill</span>
              <select className="input" name="skill" defaultValue={params.skill ?? ""}>
                <Options items={skills} empty="Any skill" />
              </select>
            </label>
            <label>
              <span className="label">Role</span>
              <select className="input" name="role" defaultValue={role ?? ""}>
                <Options items={ROLES.map((r) => ({ id: r, name: ROLE_LABEL[r] }))} empty="Any role" />
              </select>
            </label>
            <label className="col-span-2">
              <span className="label">Right now</span>
              <select className="input" name="availability" defaultValue={availability ?? ""}>
                <option value="">Anyone</option>
                <option value="free">On no project</option>
                <option value="booked">On a project</option>
              </select>
            </label>
          </>
        }
      >
        <h2 role="status" className="card mb-4 w-fit px-4 py-2 font-sans text-sm font-normal text-muted">
          {people.length} {people.length === 1 ? "person" : "people"}
        </h2>
        {people.length === 0 ? (
          <div className="card">
            <Empty>Nobody matches. Try fewer filters.</Empty>
          </div>
        ) : (
          <ul className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {people.map((p) => (
              <PersonCard key={p.id} person={p} />
            ))}
          </ul>
        )}
      </LiveFilters>
    </>
  );
}

/** Laid out as Bluepeak's business card: the symbol, then the name, role and email. Skills open underneath. */
function PersonCard({ person: p }: { person: PersonRow }) {
  const bookable = p.role === "staff" || p.role === "manager";
  return (
    <li className="card">
      <div className="p-5">
        <Image src="/bluepeak-symbol.svg" alt="" width={28} height={28} unoptimized className="mb-5" />
        <h3>
          <Link className="hover:text-brand hover:underline" href={`/people/${p.id}`}>
            {p.name}
          </Link>
        </h3>
        <div className="text-sm">{p.title ?? ROLE_LABEL[p.role]}</div>
        <a className="block truncate text-sm text-muted hover:text-brand hover:underline" href={`mailto:${p.email}`}>
          {p.email}
        </a>
        {bookable && p.currentProjects.length === 0 ? (
          <div className="mt-3 text-sm">
            <span className="badge badge-brand">Free</span>
          </div>
        ) : null}
      </div>
      {p.skills.length ? (
        <details className="group border-t border-line">
          <summary className="flex list-none items-center justify-between rounded-b-lg px-5 py-2.5 text-sm font-semibold text-muted hover:text-brand pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
            {p.skills.length} {p.skills.length === 1 ? "skill" : "skills"}
            <ChevronDown aria-hidden size={18} className="group-open:rotate-180" />
          </summary>
          <ul className="space-y-1 px-5 pb-4 text-sm">
            {p.skills.map((s) => (
              <li key={s.skillId} className="flex justify-between gap-3">
                <span>{s.name}</span>
                <span className="text-muted">{SKILL_LEVEL_LABEL[s.level]}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <div className="border-t border-line px-5 py-2.5 text-sm text-muted">No skills listed</div>
      )}
    </li>
  );
}
