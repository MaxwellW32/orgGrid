import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RequestForm } from "@/components/staffing-forms";
import { Empty, PageHeader, Section } from "@/components/ui";
import { SKILL_LEVEL_LABEL } from "@/lib/constants";
import { addDays, formatDay, isDay, today, weekStart } from "@/lib/dates";
import { allSkills, findCandidates } from "@/lib/dal/people";
import { visibleProjects } from "@/lib/dal/projects";
import { canSearchSkills } from "@/lib/permissions";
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
  const projectParam = one(params.project);

  const [skills, myProjects] = await Promise.all([allSkills(), visibleProjects(viewer)]);
  const requestable = viewer.role === "manager" ? myProjects.filter((p) => p.managerId === viewer.userId) : [];
  const candidates = skillIds.length ? await findCandidates({ skillIds, from, until }) : [];
  const chosen = new Set(skillIds);
  const available = candidates.filter((c) => c.available);

  return (
    <>
      <PageHeader title="Find people" subtitle="Pick the skills a client needs and when. Only people who are free can be requested; HR approves." />
      <form className="card card-pad mb-5">
        <fieldset>
          <legend className="label">Skills (they must have all of them)</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {skills.map((s) => (
              <label key={s.id} className={`cursor-pointer rounded-full border px-3 py-1 text-sm has-checked:border-[#0A1033] has-checked:bg-brand-soft has-checked:font-semibold has-checked:text-brand ${chosen.has(s.id) ? "" : "border-line"}`}>
                <input type="checkbox" name="skill" value={s.id} defaultChecked={chosen.has(s.id)} className="sr-only" />
                {s.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <label>
            <span className="label">Free from</span>
            <input className="input" type="date" name="from" defaultValue={from} />
          </label>
          <label>
            <span className="label">Until (optional)</span>
            <input className="input" type="date" name="until" defaultValue={until ?? ""} />
          </label>
          {projectParam ? <input type="hidden" name="project" value={projectParam} /> : null}
          <button className="btn btn-primary">Search</button>
        </div>
      </form>

      {skillIds.length === 0 ? (
        <Empty>Choose at least one skill.</Empty>
      ) : (
        <Section title={`${available.length} free · ${candidates.length - available.length} booked`}>
          {candidates.length === 0 ? (
            <Empty>Nobody has all of those skills.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {candidates.map((c) => (
                <li key={c.id} className={`px-4 py-3 ${c.available ? "" : "bg-page/70"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className={c.available ? "" : "opacity-70"}>
                      <Link className="link" href={`/people/${c.id}`}>
                        {c.name}
                      </Link>{" "}
                      <span className="text-sm text-muted">· {c.title}</span>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {c.skills
                          .filter((s) => chosen.has(s.skillId))
                          .map((s) => (
                            <span key={s.skillId} className="badge badge-brand">
                              {s.name} · {SKILL_LEVEL_LABEL[s.level]}
                            </span>
                          ))}
                      </div>
                      <div className="mt-1 text-sm">
                        {c.available ? (
                          <span className="badge badge-ok">Free from {formatDay(from)}</span>
                        ) : (
                          <span className="badge badge-muted">
                            Booked {c.bookedUntil === "open" ? "with no end date" : c.bookedUntil ? `until ${formatDay(c.bookedUntil)}` : "in that window"}
                            {c.currentProjects.length ? ` · ${c.currentProjects.map((b) => b.projectName).join(", ")}` : ""}
                          </span>
                        )}
                        {c.pendingRequests ? <span className="ml-2 badge badge-warn">{c.pendingRequests} other request(s) waiting</span> : null}
                      </div>
                    </div>
                    {c.available && requestable.length ? (
                      <RequestForm userId={c.id} projects={requestable.map((p) => ({ id: p.id, name: p.name }))} from={from} until={until} defaultProject={projectParam} />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
      {viewer.role === "manager" && requestable.length === 0 ? <p className="text-sm text-muted">You need a project of your own before you can request people.</p> : null}
    </>
  );
}
