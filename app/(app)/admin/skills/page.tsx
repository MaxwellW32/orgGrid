import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NewSkillForm, SkillRow } from "@/components/client-forms";
import { Empty, PageHeader, Section } from "@/components/ui";
import { allSkills } from "@/lib/dal/people";
import { canAdminister } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Skills catalogue" };

export default async function SkillsPage() {
  const viewer = await requireViewer();
  if (!canAdminister(viewer)) notFound();
  const skills = await allSkills();
  return (
    <>
      <PageHeader back={{ href: "/admin", label: "Admin" }} title="Skills catalogue" subtitle="One list for everyone, so “JavaScript” and “Javascript” never become two skills." />
      <Section title="Add a skill">
        <NewSkillForm />
      </Section>
      <Section title={`${skills.length} skills`}>
        {skills.length === 0 ? (
          <Empty>No skills yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {skills.map((s) => (
              <li key={s.id} className="px-4 py-2">
                <SkillRow skill={s} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
