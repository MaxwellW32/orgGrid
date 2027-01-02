import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ChartView } from "@/components/chart-view";
import { Dialog } from "@/components/dialog";
import { Empty, Section } from "@/components/ui";
import { dummyPicture, peopleOn, previewOf, type ChartBranch, type ChartPerson } from "@/lib/client-chart";

type Client = { name: string; industry: string | null };

/** The first thing on a client's page: the start of its chart, and a button that opens all of it. */
export function ClientChart({ client, branches }: { client: Client; branches: ChartBranch[] }) {
  const preview = previewOf(branches);
  const all = peopleOn(branches);
  const label = `Organization chart of ${client.name}`;
  return (
    <Section title="Organization chart">
      {branches.length === 0 ? (
        <Empty>Nobody works for this client right now. The chart fills in when it has a running project.</Empty>
      ) : (
        <>
          <ChartView label={`${label}, preview`}>
            <Chart client={client} branches={preview} preview />
          </ChartView>
          <div className="flex flex-col items-center gap-2 border-t border-line p-4">
            <Dialog title={label} trigger="Show the entire organization chart" className="btn btn-primary" fullScreen>
              <ChartView label={label} zoomable>
                <Chart client={client} branches={branches} />
              </ChartView>
            </Dialog>
            <p className="text-sm text-muted">{all} {all === 1 ? "person" : "people"} in all</p>
          </div>
        </>
      )}
    </Section>
  );
}

/** The client on top, then whoever leads each project, then their team. It draws itself from the top down (app/globals.css). */
function Chart({ client, branches, preview = false }: { client: Client; branches: ChartBranch[]; /** On a phone, only the client and the managers: a team beside them would push them off the screen. */ preview?: boolean }) {
  return (
    <>
      <div className="chart-card" style={at(0)}>
        <span className="flex size-16 items-center justify-center rounded-full bg-brand-soft">
          <Image src="/bluepeak-symbol.svg" alt="" width={30} height={30} unoptimized />
        </span>
        <span className="mt-2 font-semibold">{client.name}</span>
        <span>{client.industry ?? "Client"}</span>
      </div>
      <Row level={1}>
        {branches.map((b, i) => (
          <li key={b.projectId}>
            <span aria-hidden className="chart-line" style={at(1)} />
            <PersonCard person={b.manager} level={1} order={i} note={b.projectName} />
            {b.team.length ? (
              <Row level={2} className={preview ? "max-md:hidden" : ""}>
                {b.team.map((p, n) => (
                  <li key={p.id}>
                    <span aria-hidden className="chart-line" style={at(2)} />
                    <PersonCard person={p} level={2} order={n} />
                  </li>
                ))}
              </Row>
            ) : null}
          </li>
        ))}
      </Row>
    </>
  );
}

function Row({ level, className = "", children }: { level: number; className?: string; children: ReactNode }) {
  return (
    <>
      <span aria-hidden className={`chart-stem ${className}`} style={at(level)} />
      <ul className={`chart-row ${className}`}>{children}</ul>
    </>
  );
}

function PersonCard({ person, level, order, note }: { person: ChartPerson | null; level: number; order: number; note?: string }) {
  const below = note ? <span className="mt-1 text-xs text-muted">{note}</span> : null;
  if (!person) {
    return (
      <div className="chart-card border-dashed" style={at(level, order)}>
        <span className="size-16 rounded-full bg-glacier" />
        <span className="mt-2 font-semibold">No manager yet</span>
        {below}
      </div>
    );
  }
  return (
    <Link href={`/people/${person.id}`} className="chart-card hover:border-brand hover:text-brand" style={at(level, order)}>
      <Image src={dummyPicture(person.id)} alt="" width={64} height={64} unoptimized className="rounded-full" />
      <span className="mt-2 font-semibold">{person.name}</span>
      <span>{person.role}</span>
      {below}
    </Link>
  );
}

/** When it appears: level by level, and along a level one after another. */
const at = (level: number, order = 0) => ({ "--level": level, "--order": Math.min(order, 8) }) as CSSProperties;
