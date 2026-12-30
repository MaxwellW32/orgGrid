import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NewPersonForm } from "@/components/client-forms";
import { AddPeopleList, InviteButton } from "@/components/invites";
import { Empty, FilterBar, PageHeader, Section, Views } from "@/components/ui";
import { aiEngine } from "@/lib/ai/engine";
import { ROLE_LABEL } from "@/lib/constants";
import { dayOf, formatDay } from "@/lib/dates";
import { accessOf, listPeople, peopleOptions, type Access } from "@/lib/dal/people";
import { canAdminister } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const viewer = await requireViewer();
  if (!canAdminister(viewer)) notFound();
  const params = await searchParams;
  const q = params.q?.trim() || undefined;
  const waitingOnly = params.show === "waiting";
  const [found, options, access] = await Promise.all([listPeople({ includeInactive: true, q }), peopleOptions(), accessOf()]);
  const stateOf = (id: string) => access.get(id)?.state ?? "added";
  const waiting = found.filter((p) => p.active && stateOf(p.id) !== "joined");
  const uninvited = waiting.filter((p) => stateOf(p.id) === "added");
  const people = waitingOnly ? waiting : found;
  const href = (show: string) => `/admin?${new URLSearchParams({ ...(q ? { q } : {}), ...(show ? { show } : {}) })}`;
  const ai = aiEngine();
  const left = people.filter((p) => !p.active).length;
  return (
    <>
      <PageHeader
        title="Admin"
        subtitle="Who can sign in, and what they can do. People use Google or an email link at the address you give them."
        actions={
          <>
            <Link className="btn" href="/admin/skills">
              Skills list
            </Link>
            <Link className="btn" href="/admin/audit">
              Change history
            </Link>
            <AddPeopleList known={[...access.values()].map((a) => a.email)} />
            <NewPersonForm people={options} />
          </>
        }
      />
      <FilterBar clearHref={q ? "/admin" : null}>
        {waitingOnly ? <input type="hidden" name="show" value="waiting" /> : null}
        <label className="col-span-2 sm:min-w-64">
          <span className="label">Search</span>
          <input className="input" type="search" name="q" defaultValue={q ?? ""} placeholder="Name, title, email, place" />
        </label>
      </FilterBar>
      <Section
        title={`${people.length - left} ${people.length - left === 1 ? "person" : "people"}${left ? `, ${left} left the company` : ""}`}
        actions={
          <>
            {uninvited.length > 1 ? (
              <InviteButton ids={uninvited.map((p) => p.id)} confirm={`Email an invite to ${uninvited.length} people who haven't had one?`}>
                Invite {uninvited.length} people
              </InviteButton>
            ) : null}
            <Views
              label="Who to show"
              items={[
                { href: href(""), label: "Everyone", active: !waitingOnly },
                { href: href("waiting"), label: `Not joined yet (${waiting.length})`, active: waitingOnly },
              ]}
            />
          </>
        }
      >
        {people.length === 0 ? <Empty>{waitingOnly && !q ? "Everyone has joined." : "Nobody matches that."}</Empty> : null}
        <table className="table table-stack">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Reports to</th>
              <th>Joined</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link className="link" href={`/people/${p.id}`}>
                    {p.name}
                  </Link>{" "}
                  {p.active ? null : <span className="badge badge-muted">Left</span>}
                  <div className="text-xs text-muted">{p.title}</div>
                </td>
                <td data-label="Email" className="break-all">
                  {p.email}
                </td>
                <td data-label="Role">{ROLE_LABEL[p.role]}</td>
                <td data-label="Reports to">{p.reportsToName ?? "—"}</td>
                <td data-label="Joined">{p.active || stateOf(p.id) === "joined" ? <Joined id={p.id} name={p.name} access={access.get(p.id)} /> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      {/* Which of the two ways is on, for whoever sets the app up (lib/ai/engine.ts). */}
      <p className="card card-pad text-sm text-muted">
        <strong className="text-ink">AI suggestions:</strong> {ai === null ? "off. Projects are planned by hand." : ai.via === "local" ? `on, through Claude on this computer (${ai.model}). For trying out only.` : `on, through Anthropic's API (${ai.model}).`}
      </p>
    </>
  );
}

/** Signed in already, or invited, or only added: and the button for whoever still has to come. */
function Joined({ id, name, access }: { id: string; name: string; access?: Access }) {
  const day = access?.at ? formatDay(dayOf(access.at)) : null;
  if (access?.state === "joined") return <span className="whitespace-nowrap">Joined {day}</span>;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className={`badge ${access?.state === "invited" ? "badge-brand" : "badge-muted"}`}>{access?.state === "invited" ? `Invited ${day}` : "Not invited"}</span>
      <InviteButton ids={[id]}>
        {access?.state === "invited" ? "Send again" : "Send invite"}
        <span className="sr-only"> to {name}</span>
      </InviteButton>
    </span>
  );
}
