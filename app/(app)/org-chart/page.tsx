import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { COMPANY_NAME } from "@/lib/constants";
import { listPeople, type PersonRow } from "@/lib/dal/people";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Reporting lines" };

const personLink = "font-semibold hover:text-brand hover:underline";

/** Who reports to whom inside Bluepeak. Opened from People; a client's own chart is on the client's page. */
export default async function ReportingLinesPage() {
  await requireViewer();
  const people = await listPeople();
  const known = new Set(people.map((p) => p.id));
  const byBoss = new Map<string | null, PersonRow[]>();
  for (const p of people) {
    const key = p.reportsToId && known.has(p.reportsToId) ? p.reportsToId : null;
    byBoss.set(key, [...(byBoss.get(key) ?? []), p]);
  }
  const name = (p: PersonRow) => (
    <>
      <Link className={personLink} href={`/people/${p.id}`}>
        {p.name}
      </Link>
      <span className="block text-sm text-muted">{p.title}</span>
    </>
  );
  /** Below the second level: plain nested lists. */
  const branch = (bossId: string, depth: number): React.ReactNode => {
    const reports = byBoss.get(bossId) ?? [];
    if (reports.length === 0 || depth > 8) return null;
    return (
      <ul className="space-y-2">
        {reports.map((p) => (
          <li key={p.id}>
            {name(p)}
            {byBoss.has(p.id) ? <div className="mt-2 border-l border-line pl-4">{branch(p.id, depth + 1)}</div> : null}
          </li>
        ))}
      </ul>
    );
  };
  const tops = byBoss.get(null) ?? [];
  const alone = tops.filter((p) => !byBoss.has(p.id));
  return (
    <div className="space-y-6">
      <PageHeader up={{ href: "/people", label: "People" }} title="Reporting lines" subtitle={`Who reports to whom inside ${COMPANY_NAME}.`} />
      {tops
        .filter((p) => byBoss.has(p.id))
        .map((top) => (
          <section key={top.id} className="card overflow-hidden">
            <div className="border-b border-line px-4 py-3">{name(top)}</div>
            <ul className="grid gap-x-8 gap-y-6 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {byBoss.get(top.id)!.map((p) => (
                <li key={p.id}>
                  {name(p)}
                  {byBoss.has(p.id) ? <div className="mt-2 border-l-2 border-glacier pl-4">{branch(p.id, 2)}</div> : null}
                </li>
              ))}
            </ul>
          </section>
        ))}
      {alone.length ? (
        <section className="card overflow-hidden">
          <div className="border-b border-line px-4 py-3 font-semibold">Report to nobody</div>
          <ul className="grid gap-x-8 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {alone.map((p) => (
              <li key={p.id}>{name(p)}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
