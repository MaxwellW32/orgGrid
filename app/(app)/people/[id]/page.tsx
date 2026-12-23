import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditPersonForm, SkillEditor } from "@/components/client-forms";
import { History } from "@/components/history";
import { TaskList } from "@/components/task-list";
import { PageHeader, Section } from "@/components/ui";
import { GuardError } from "@/lib/action-result";
import { ROLE_LABEL } from "@/lib/constants";
import { formatDay, today } from "@/lib/dates";
import { historyOf } from "@/lib/dal/audit";
import { tasksOfPerson } from "@/lib/dal/delivery";
import { allSkills, getPerson, peopleOptions } from "@/lib/dal/people";
import { canAdminister, canEditSkillsOf, canSeePersonReport } from "@/lib/permissions";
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
  const [catalogue, history, everyone, tasks] = await Promise.all([
    allSkills(),
    admin || viewer.userId === id ? historyOf("user", id, 40) : Promise.resolve([]),
    admin ? peopleOptions() : Promise.resolve([]),
    canSeePersonReport(viewer, id) ? tasksOfPerson(id) : Promise.resolve([]),
  ]);
  const day = today();
  return (
    <>
      <PageHeader
        back={{ href: "/people", label: "People" }}
        title={person.name}
        subtitle={`${person.title ?? ROLE_LABEL[person.role]} · ${ROLE_LABEL[person.role]}${person.active ? "" : " · no longer here"}`}
        actions={
          canSeePersonReport(viewer, id) && (person.role === "staff" || person.role === "manager") ? (
            <Link className="btn" href={`/reports/people/${id}`}>
              Track record
            </Link>
          ) : null
        }
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <div>
          <Section title="Details">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 p-4 text-sm">
              <dt className="text-muted">Email</dt>
              <dd>{person.email}</dd>
              <dt className="text-muted">Phone</dt>
              <dd>{person.phone ?? "—"}</dd>
              <dt className="text-muted">Department</dt>
              <dd>{person.department ?? "—"}</dd>
              <dt className="text-muted">Location</dt>
              <dd>{person.location ?? "—"}</dd>
              <dt className="text-muted">Reports to</dt>
              <dd>
                {person.reportsToId ? (
                  <Link className="link" href={`/people/${person.reportsToId}`}>
                    {person.reportsToName}
                  </Link>
                ) : (
                  "—"
                )}
              </dd>
            </dl>
          </Section>
          <Section title="Skills">
            <SkillEditor userId={id} skills={person.skills} catalogue={catalogue} editable={canEditSkillsOf(viewer, id)} />
          </Section>
          <Section title="Projects">
            {person.bookings.length === 0 ? (
              <p className="p-4 text-sm text-muted">On no project right now.</p>
            ) : (
              <ul className="divide-y divide-line">
                {person.bookings
                  .sort((a, b) => b.start.localeCompare(a.start))
                  .map((b) => (
                    <li key={b.projectId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
                      <span className="font-semibold">{b.projectName}</span>
                      <span className="text-muted">
                        {formatDay(b.start)} – {b.end ? formatDay(b.end) : "open"}
                        {b.start <= day && (b.end === null || b.end >= day) ? " · now" : b.start > day ? " · upcoming" : ""}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </Section>
        </div>
        <div>
          {canSeePersonReport(viewer, id) ? (
            <Section title="Open tasks">
              <TaskList tasks={tasks} today={day} showProject />
            </Section>
          ) : null}
          {admin ? (
            <Section title="Edit (admin)">
              <EditPersonForm person={person} people={everyone} active={person.active} />
            </Section>
          ) : null}
          {admin || viewer.userId === id ? (
            <Section title="History">
              <History rows={history} />
            </Section>
          ) : null}
        </div>
      </div>
    </>
  );
}
