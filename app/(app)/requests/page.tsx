import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RequestList } from "@/components/request-list";
import { Empty, More, PageHeader, Section } from "@/components/ui";
import { openableProjects } from "@/lib/dal/projects";
import { listRequests } from "@/lib/dal/requests";
import { getScope } from "@/lib/dal/scope";
import { cutOff } from "@/lib/lists";
import { canStaff } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Requests" };

const DECIDED_SHOWN = 8;

export default async function RequestsPage() {
  const viewer = await requireViewer();
  if (viewer.role === "staff") redirect("/home");
  if (canStaff(viewer)) redirect("/home");
  const scope = await getScope(viewer);
  const [pending, decided, canOpen] = await Promise.all([listRequests(viewer, ["pending"], scope), listRequests(viewer, ["approved", "declined", "withdrawn"], scope), openableProjects(viewer)]);
  const books = canStaff(viewer);
  const { shown: latest, rest: earlier } = cutOff(decided, DECIDED_SHOWN);
  return (
    <>
      <PageHeader
        kind={scope.label ?? undefined}
        title="Requests for people"
        subtitle={books ? "Managers ask for people. Approving a request books the person; declining needs a reason." : "The people you asked for, and what HR decided."}
        actions={
          books ? null : (
            <Link className="btn btn-primary" href="/find">
              Find people
            </Link>
          )
        }
      />
      <Section title={`Waiting (${pending.length})`}>
        {pending.length ? <RequestList rows={pending} viewer={viewer} canOpen={canOpen} /> : <Empty>{books ? "Nothing to decide." : "Nothing waiting. Find people to ask for someone."}</Empty>}
      </Section>
      <Section title="Decided">
        {decided.length ? <RequestList rows={latest} viewer={viewer} canOpen={canOpen} /> : <Empty>Nothing decided yet.</Empty>}
        {earlier.length ? (
          <More label={`${earlier.length} earlier`}>
            <RequestList rows={earlier} viewer={viewer} canOpen={canOpen} />
          </More>
        ) : null}
      </Section>
    </>
  );
}
