import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditSkillForm, NewSkillForm } from "@/components/client-forms";
import { Empty, PageHeader } from "@/components/ui";
import { allSkills } from "@/lib/dal/people";
import { canAdminister } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Skills list" };

export default async function SkillsPage() {
  const viewer = await requireViewer();
  if (!canAdminister(viewer)) notFound();
  const skills = await allSkills();
  const categories = [...new Set(skills.map((s) => s.category ?? "Other"))].sort();
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/admin", label: "Admin" }]}
        title="Skills list"
        subtitle="One list for everyone, so “JavaScript” and “Javascript” never become two skills."
        actions={<NewSkillForm />}
      />
      {skills.length === 0 ? (
        <div className="card">
          <Empty>No skills yet. Add the first one.</Empty>
        </div>
      ) : null}
      <div className="columns-1 gap-4 md:columns-2 xl:columns-3">
        {categories.map((category) => (
          <section key={category} className="card mb-4 break-inside-avoid">
            <h2 className="border-b border-line px-4 py-3">{category}</h2>
            <ul className="divide-y divide-line">
              {skills
                .filter((s) => (s.category ?? "Other") === category)
                .map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <div>
                      <span className="font-semibold">{s.name}</span>
                      <Link className="block text-sm text-muted hover:text-brand hover:underline" href={`/people?skill=${s.id}`}>
                        {s.people} {s.people === 1 ? "person" : "people"}
                      </Link>
                    </div>
                    <EditSkillForm skill={s} />
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
