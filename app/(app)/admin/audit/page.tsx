import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { History } from "@/components/history";
import { FilterBar, Options, PageHeader, Section } from "@/components/ui";
import { isDay } from "@/lib/dates";
import { auditSearch } from "@/lib/dal/audit";
import { peopleOptions } from "@/lib/dal/people";
import { canAdminister } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Change history" };

/** What an audit row is about, in the words the screens use. */
const TYPES: Record<string, string> = {
  organization: "Clients",
  project: "Projects",
  sow: "Statements of work",
  assignment: "Bookings",
  request: "Requests",
  deliverable: "Deliverables",
  task: "Tasks",
  user: "People",
  skill: "Skills",
};

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const viewer = await requireViewer();
  if (!canAdminister(viewer)) notFound();
  const params = await searchParams;
  const filters = {
    entityType: Object.hasOwn(TYPES, params.type ?? "") ? params.type : undefined,
    actorId: params.actor || undefined,
    from: isDay(params.from) ? params.from : undefined,
    to: isDay(params.to) ? params.to : undefined,
    text: params.q?.trim() || undefined,
  };
  const [rows, people] = await Promise.all([auditSearch(filters), peopleOptions()]);
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/admin", label: "Admin" }]}
        title="Change history"
        subtitle="Every change anyone made: who, what and when. Nothing here can be edited or deleted."
      />
      <FilterBar clearHref={Object.values(filters).some(Boolean) ? "/admin/audit" : null}>
        <label className="col-span-2">
          <span className="label">Contains</span>
          <input className="input" type="search" name="q" defaultValue={filters.text ?? ""} />
        </label>
        <label>
          <span className="label">About</span>
          <select className="input" name="type" defaultValue={filters.entityType ?? ""}>
            <Options items={Object.entries(TYPES).map(([id, name]) => ({ id, name }))} empty="Everything" />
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
      </FilterBar>
      <Section title={rows.length === 300 ? "The newest 300 changes" : `${rows.length} ${rows.length === 1 ? "change" : "changes"}`}>
        <History rows={rows} />
      </Section>
    </>
  );
}
