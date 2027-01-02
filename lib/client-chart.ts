// A client's organization chart: the client, who leads each of its projects, and their team. Pure, so it can be tested;
// components/org-chart.tsx draws it.

export type ChartPerson = { id: string; name: string; role: string };
/** One project of the client: who leads it (nobody yet is null) and who is on it now. */
export type ChartBranch = { projectId: string; projectName: string; manager: ChartPerson | null; team: ChartPerson[] };

/** How many people are on it. Someone who leads two projects is drawn twice and counted once. */
export function peopleOn(branches: ChartBranch[]): number {
  return new Set(branches.flatMap((b) => [b.manager, ...b.team]).flatMap((p) => p?.id ?? [])).size;
}

/** What fits across a page without scrolling: three projects, with six people between them. */
const BRANCHES = 3;
const TEAM = 6;

/** The start of the chart, for the client's page. The whole one opens from there. */
export function previewOf(branches: ChartBranch[]): ChartBranch[] {
  const shown = branches.slice(0, BRANCHES);
  const each = Math.floor(TEAM / Math.max(1, shown.length));
  return shown.map((b) => ({ ...b, team: b.team.slice(0, each) }));
}

const PICTURES = 10;

/** A drawn stand-in for a photo, until people have their own: always the same one for the same person. */
export function dummyPicture(personId: string): string {
  let sum = 0;
  for (const ch of personId) sum = (sum * 31 + ch.charCodeAt(0)) >>> 0;
  return `/avatars/${(sum % PICTURES) + 1}.svg`;
}
