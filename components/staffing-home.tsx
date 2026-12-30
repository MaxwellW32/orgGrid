import { RequestList } from "@/components/request-list";
import { Empty, Section } from "@/components/ui";
import { openableProjects } from "@/lib/dal/projects";
import { listRequests } from "@/lib/dal/requests";
import type { Viewer } from "@/lib/permissions";

/** HR and admins start with every staffing request, grouped by its current status. */
export async function StaffingHome({ viewer }: { viewer: Viewer }) {
  const [pending, decided, canOpen] = await Promise.all([
    listRequests(viewer, ["pending"]),
    listRequests(viewer, ["approved", "declined", "withdrawn"]),
    openableProjects(viewer),
  ]);
  return (
    <>
      <Section title={`Waiting (${pending.length})`}>
        {pending.length ? <RequestList rows={pending} viewer={viewer} canOpen={canOpen} /> : <Empty>Nothing to decide.</Empty>}
      </Section>
      <Section title={`Decided (${decided.length})`}>
        {decided.length ? <RequestList rows={decided} viewer={viewer} canOpen={canOpen} /> : <Empty>No decided requests yet.</Empty>}
      </Section>
    </>
  );
}
