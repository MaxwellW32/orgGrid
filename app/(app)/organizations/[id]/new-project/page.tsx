import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewProject } from "@/components/new-project";
import { PageHeader } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { aiOn } from "@/lib/ai/engine";
import { today } from "@/lib/dates";
import { runningProjectsHealth } from "@/lib/dal/health";
import { listPeople } from "@/lib/dal/people";
import { getOrganization } from "@/lib/dal/projects";
import { canManageClients } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  if (!canManageClients(viewer)) notFound();
  const org = await getOrganization(id).catch((error) => {
    if (error instanceof GuardError) notFound();
    throw error;
  });
  const [managers, running] = await Promise.all([listPeople({ role: "manager" }), runningProjectsHealth()]);
  return (
    <>
      <PageHeader
        crumbs={[
          { href: "/organizations", label: "Clients" },
          { href: `/organizations/${id}`, label: org.name },
        ]}
        title={`New project for ${org.name}`}
        subtitle="Start from the statement of work, or fill it in yourself."
      />
      <NewProject
        organizationId={id}
        defaultStart={today()}
        ai={aiOn()}
        managers={managers.map((m) => ({
          id: m.id,
          name: m.name,
          title: m.title,
          bookings: m.bookings,
          leads: running.filter((p) => p.managerId === m.id).map((p) => ({ name: p.name, client: p.organizationName, health: p.health.health })),
        }))}
      />
    </>
  );
}
