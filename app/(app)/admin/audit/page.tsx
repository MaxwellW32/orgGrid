import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "@/components/history";
import { Options, PageHeader, Section } from "@/components/ui";
import { isDay } from "@/lib/dates";
import { auditSearch } from "@/lib/dal/audit";
import { peopleOptions } from "@/lib/dal/people";
import { canAdminister } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Audit log" };

const TYPES = ["organization", "project", "sow", "assignment", "request", "deliverable", "task", "user", "skill"];

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const viewer = await requireViewer();
  if (!canAdminister(viewer)) notFound();
  const params = await searchParams;
  const filters = {
    entityType: TYPES.includes(params.type ?? "") ? params.type : undefined,
    actorId: params.actor || undefined,
    from: isDay(params.from) ? params.from : undefined,
    to: isDay(params.to) ? params.to : undefined,
    text: params.q?.trim() || undefined,
  };
  const [rows, people] = await Promise.all([auditSearch(filters), peopleOptions()]);
  return (
    <>
      <PageHeader back={{ href: "/admin", label: "Admin" }} title="Audit log" subtitle="Every change anyone made: who, what, when, and before → after. Nothing here can be edited or deleted." />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <label className="min-w-48">
          <span className="label">Contains</span>
          <input className="input" name="q" defaultValue={filters.text ?? ""} />
        </label>
        <label>
          <span className="label">Kind</span>
          <select className="input" name="type" defaultValue={filters.entityType ?? ""}>
            <option value="">Everything</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Who</span>
          <select className="input" name="actor" defaultValue={filters.actorId ?? ""}>
            <Options items={people} empty="Anyone" />
          </select>
        </label>
        <label>
          <span className="label">From</span>
          <input className="input" type="date" name="from" defaultValue={filters.from ?? ""} />
        </label>
        <label>
          <span className="label">To</span>
          <input className="input" type="date" name="to" defaultValue={filters.to ?? ""} />
        </label>
        <button className="btn btn-primary">Filter</button>
        <Link className="btn" href="/admin/audit">
          Clear
        </Link>
      </form>
      <Section title={`${rows.length} changes${rows.length === 300 ? " (the newest 300)" : ""}`}>
        <History rows={rows} showEntity />
      </Section>
    </>
  );
}
