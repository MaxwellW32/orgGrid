import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FindPeople } from "@/components/live-search";
import { PlacePerson } from "@/components/staffing-forms";
import { Empty, PageHeader, Section } from "@/components/ui";
import { SKILL_LEVEL_LABEL } from "@/lib/constants";
import { addDays, formatDay, isDay, today, weekStart } from "@/lib/dates";
import { allSkills, findCandidates, searchWords, type Candidate } from "@/lib/dal/people";
import { projectsToStaff } from "@/lib/dal/projects";
import { canSearchSkills, canStaff } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Find people" };

export default async function FindPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer();
  if (!canSearchSkills(viewer)) redirect("/people");
  const params = await searchParams;
  const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const skillIds = list(params.skill);
  const q = one(params.q)?.trim() ?? "";
  const nextMonday = addDays(weekStart(today()), 7);
  const from = isDay(one(params.from)) ? one(params.from)! : nextMonday;
  const untilRaw = one(params.until);
  const until = isDay(untilRaw) && untilRaw! >= from ? untilRaw! : null;
  const freeOnly = one(params.free) === "1";

  const [skills, projects, candidates] = await Promise.all([allSkills(), projectsToStaff(viewer), findCandidates({ q, skillIds, from, until })]);
  const project = projects.find((p) => p.id === one(params.project));
  const chosen = new Set(skillIds);
  const free = candidates.filter((c) => c.available);
  const shown = freeOnly ? free : candidates;
  const books = canStaff(viewer);

  return (
    <>
      <PageHeader
        crumbs={project ? [{ href: `/projects/${project.id}`, label: project.name }] : []}
        title={project ? `Find people for ${project.name}` : "Find people"}
        subtitle={`Type or choose what you need; the list follows. ${books ? "You can book anyone who is free." : "You can request anyone who is free; HR approves."}`}
      />
      {projects.length === 0 ? <p className="card mb-6 px-4 py-3 text-sm text-muted">{books ? "Add a project first to book people on it." : "You need a project of your own before you can request people."}</p> : null}
      <FindPeople key={project?.id ?? "any"} projectId={project?.id} skills={skills.map(({ id, name, category }) => ({ id, name, category }))} defaultFrom={nextMonday} found={shown.length} initial={{ q, skills: skillIds, from, until: until ?? "", free: freeOnly }}>
        <Section title={<span role="status">{freeOnly ? `${free.length} free` : `${free.length} free, ${candidates.length - free.length} booked`}</span>}>
          {shown.length === 0 ? (
            <Empty>{candidates.length ? "Everyone who matches is booked on those dates." : "Nobody matches. Try fewer skills or another word."}</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((c) => (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-4 py-4">
                  <div className="min-w-0 flex-1 basis-64">
                    <Link className="link" href={`/people/${c.id}`}>
                      {c.name}
                    </Link>
                    <span className="text-muted"> · {c.title}</span>
                    <Skills person={c} chosen={chosen} words={searchWords(q)} />
                    <div className="mt-1 text-sm text-muted">
                      {c.available
                        ? `Free from ${formatDay(from)}`
                        : `Booked ${c.bookedUntil === "open" ? "with no end date" : c.bookedUntil ? `until ${formatDay(c.bookedUntil)}` : "in those dates"}${c.currentProjects.length ? `, on ${c.currentProjects.map((b) => b.projectName).join(" and ")}` : ""}`}
                    </div>
                    {c.pendingRequests ? (
                      <div className="mt-1 text-sm text-warn">
                        {c.pendingRequests} other {c.pendingRequests === 1 ? "request" : "requests"} waiting for them
                      </div>
                    ) : null}
                  </div>
                  {!c.available ? (
                    <span className="badge badge-muted">Booked</span>
                  ) : projects.length ? (
                    <PlacePerson key={`${from} ${until}`} mode={books ? "book" : "request"} person={{ id: c.id, name: c.name }} projects={projects} from={from} until={until} defaultProject={project?.id} />
                  ) : (
                    <span className="badge badge-brand">Free</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </FindPeople>
    </>
  );
}

/** What was asked for first and in bold, then what else they know. */
function Skills({ person, chosen, words }: { person: Candidate; chosen: Set<string>; words: string[] }) {
  if (person.skills.length === 0) return <div className="mt-1 text-sm text-muted">No skills listed</div>;
  const asked = (s: Candidate["skills"][number]) => chosen.has(s.skillId) || words.some((w) => s.name.toLowerCase().includes(w.toLowerCase()));
  const label = (s: Candidate["skills"][number]) => `${s.name} (${SKILL_LEVEL_LABEL[s.level].toLowerCase()})`;
  const first = person.skills.filter(asked);
  const rest = person.skills.filter((s) => !asked(s));
  return (
    <div className="mt-1 text-sm">
      {first.length ? <strong>{first.map(label).join(", ")}</strong> : null}
      {first.length && rest.length ? ", " : null}
      <span className={first.length ? "text-muted" : ""}>{rest.map(label).join(", ")}</span>
    </div>
  );
}
