import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditPersonForm, SkillEditor } from "@/components/client-forms";
import { History } from "@/components/history";
import { PlacePerson } from "@/components/staffing-forms";
import { TaskList } from "@/components/task-list";
import { Empty, Facts, FoldedSection, LinkIf, PageHeader, Section } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { ROLE_LABEL } from "@/lib/constants";
import { formatDay, today } from "@/lib/dates";
import { historyOf } from "@/lib/dal/audit";
import { tasksOfPerson } from "@/lib/dal/delivery";
import { allSkills, getPerson, peopleOptions } from "@/lib/dal/people";
import { openableProjects, projectsToStaff } from "@/lib/dal/projects";
import { canAdminister, canEditSkillsOf, canSeePersonReport, canStaff } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Person" };

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  const person = await getPerson(id).catch((error) => {
    if (error instanceof GuardError) notFound();
    throw error;
  });
  const admin = canAdminister(viewer);
  const works = person.role === "staff" || person.role === "manager";
  const seesWork = works && canSeePersonReport(viewer, id);
  const seesHistory = admin || viewer.userId === id;
  const [catalogue, history, everyone, tasks, canOpen, projects] = await Promise.all([
    allSkills(),
    seesHistory ? historyOf("user", id, 40) : Promise.resolve([]),
    admin ? peopleOptions() : Promise.resolve([]),
    seesWork ? tasksOfPerson(id) : Promise.resolve([]),
    openableProjects(viewer),
    person.active && person.role === "staff" ? projectsToStaff(viewer) : Promise.resolve([]),
  ]);
  const day = today();
  const free = person.freeFrom === null ? "Booked with no end date" : person.freeFrom === day ? "Now" : formatDay(person.freeFrom);
  return (
    <>
      <PageHeader
        back={{ href: "/people", label: "Back to people" }}
        title={person.name}
        subtitle={`${person.title ?? ROLE_LABEL[person.role]}${person.active ? "" : " · no longer here"}`}
        actions={
          <>
            {admin ? <EditPersonForm person={person} people={everyone} active={person.active} /> : null}
            {seesWork ? (
              <Link className="btn" href={`/reports/people/${id}`}>
                {viewer.userId === id ? "My record" : "Track record"}
              </Link>
            ) : null}
            {projects.length ? (
              <PlacePerson
                mode={canStaff(viewer) ? "book" : "request"}
                person={{ id, name: person.name }}
                projects={projects}
                from={person.freeFrom ?? day}
                className="btn btn-primary"
              />
            ) : null}
          </>
        }
      />
      <div className="grid items-start gap-x-6 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <Section title="Details">
            <Facts
              className="p-4"
              items={[
                [
                  "Email",
                  <a key="email" className="link" href={`mailto:${person.email}`}>
                    {person.email}
                  </a>,
                ],
                ["Phone", person.phone],
                ["Role", ROLE_LABEL[person.role]],
                ["Department", person.department],
                ["Location", person.location],
                [
                  "Reports to",
                  person.reportsToId ? (
                    <Link key="boss" className="link" href={`/people/${person.reportsToId}`}>
                      {person.reportsToName}
                    </Link>
                  ) : null,
                ],
                ...(person.role === "staff" ? ([["Free from", free]] as [string, string][]) : []),
              ]}
            />
          </Section>
          <Section title="Skills">
            <SkillEditor userId={id} skills={person.skills} catalogue={catalogue} editable={canEditSkillsOf(viewer, id)} />
          </Section>
        </div>
        <div>
          {works ? (
            <Section title="Projects">
              {person.bookings.length === 0 ? (
                <Empty>On no project right now.</Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {[...person.bookings]
                    .sort((a, b) => b.start.localeCompare(a.start))
                    .map((b) => (
                      <li key={`${b.projectId}-${b.start}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3">
                        <div>
                          <LinkIf ok={canOpen(b.projectId)} href={`/projects/${b.projectId}`} className="link-project">
                            {b.projectName}
                          </LinkIf>
                          <div className="text-sm text-muted">{b.organizationName}</div>
                        </div>
                        <div className="text-sm sm:text-right">
                          {b.start <= day && (b.end === null || b.end >= day) ? "On it now" : b.start > day ? "Coming up" : <span className="text-muted">Finished</span>}
                          <div className="text-muted">
                            {formatDay(b.start)} – {b.end ? formatDay(b.end) : "open"}
                          </div>
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </Section>
          ) : null}
          {seesWork ? (
            <Section title="Open tasks">
              <TaskList tasks={tasks} today={day} canOpen={canOpen} />
            </Section>
          ) : null}
          {seesHistory ? (
            <FoldedSection title="History">
              <History rows={history} />
            </FoldedSection>
          ) : null}
        </div>
      </div>
    </>
  );
}
