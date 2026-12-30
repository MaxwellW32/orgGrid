import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlacePerson } from "@/components/staffing-forms";
import { Empty, PageHeader, Section } from "@/components/ui";
import { SKILL_LEVEL_LABEL } from "@/lib/constants";
import { addDays, formatDay, isDay, today, weekStart } from "@/lib/dates";
import { allSkills, findCandidates } from "@/lib/dal/people";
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
  const nextMonday = addDays(weekStart(today()), 7);
  const from = isDay(one(params.from)) ? one(params.from)! : nextMonday;
  const untilRaw = one(params.until);
  const until = isDay(untilRaw) && untilRaw! >= from ? untilRaw! : null;

  const [skills, projects] = await Promise.all([allSkills(), projectsToStaff(viewer)]);
  const project = projects.find((p) => p.id === one(params.project));
  const candidates = skillIds.length ? await findCandidates({ skillIds, from, until }) : [];
  const chosen = new Set(skillIds);
  const available = candidates.filter((c) => c.available).length;
  const categories = [...new Set(skills.map((s) => s.category ?? "Other"))].sort();
  const books = canStaff(viewer);

  return (
    <>
      <PageHeader
        crumbs={project ? [{ href: `/projects/${project.id}`, label: project.name }] : []}
        title={project ? `Find people for ${project.name}` : "Find people"}
        subtitle={`Choose the skills you need and when. ${books ? "You can book anyone who is free." : "You can request anyone who is free; HR approves."}`}
      />
      <form className="card mb-6 p-5">
        {project ? <input type="hidden" name="project" value={project.id} /> : null}
        <fieldset>
          <legend className="label">Skills</legend>
          <p className="mb-3 text-sm text-muted">People need to have all the ones you choose.</p>
          <div className="space-y-3">
            {categories.map((category) => (
              <div key={category} className="grid gap-x-4 gap-y-1 sm:grid-cols-[7rem_1fr]">
                <span className="text-sm text-muted sm:pt-1.5">{category}</span>
                <div className="flex flex-wrap gap-2">
                  {skills
                    .filter((s) => (s.category ?? "Other") === category)
                    .map((s) => (
                      <label
                        key={s.id}
                        className="flex cursor-pointer items-center rounded-full border border-line px-3 py-1 text-sm outline-brand hover:border-brand has-checked:border-brand has-checked:bg-brand has-checked:font-semibold has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 pointer-coarse:min-h-11"
                      >
                        <input type="checkbox" name="skill" value={s.id} defaultChecked={chosen.has(s.id)} className="sr-only" />
                        {s.name}
                      </label>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label>
            <span className="label">Free from</span>
            <input className="input" type="date" name="from" defaultValue={from} />
          </label>
          <label>
            <span className="label">Until (optional)</span>
            <input className="input" type="date" name="until" defaultValue={until ?? ""} />
          </label>
          <button className="btn btn-primary">Search</button>
        </div>
      </form>

      {skillIds.length === 0 ? null : (
        <Section title={`${available} free, ${candidates.length - available} booked`}>
          {candidates.length === 0 ? (
            <Empty>Nobody has all of those skills. Try fewer.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {candidates.map((c) => (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-4 py-4">
                  <div className="min-w-0">
                    <Link className="link" href={`/people/${c.id}`}>
                      {c.name}
                    </Link>
                    <span className="text-muted"> · {c.title}</span>
                    <div className="mt-1 text-sm">
                      {c.skills
                        .filter((s) => chosen.has(s.skillId))
                        .map((s) => `${s.name} (${SKILL_LEVEL_LABEL[s.level].toLowerCase()})`)
                        .join(", ")}
                    </div>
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
                    <PlacePerson mode={books ? "book" : "request"} person={{ id: c.id, name: c.name }} projects={projects} from={from} until={until} defaultProject={project?.id} />
                  ) : (
                    <span className="badge badge-brand">Free</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
      {projects.length === 0 ? <p className="card px-4 py-3 text-sm text-muted">{books ? "Add a project first to book people on it." : "You need a project of your own before you can request people."}</p> : null}
    </>
  );
}
