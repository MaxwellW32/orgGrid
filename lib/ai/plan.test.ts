import { describe, expect, it } from "vitest";
import { z } from "zod";
import { aiEngine } from "@/lib/ai/engine";
import { dayWithin, deliverablesAnswer, deliverablesDraft, descriptionAnswer, descriptionQuestion, findQuote, projectAnswer, refs, subtasksAnswer, tasksAnswer, teamAnswer, toDeliverables, toProject, toTasks, toTeam } from "@/lib/ai/plan";

const range = { start: "2027-01-11", end: "2027-04-30" };
const people = refs([{ id: "u-tommy", name: "Tommy Grant", facts: "Manager." }, { id: "u-john", name: "John Brown", facts: "Python." }]);

describe("which Claude is asked", () => {
  it("uses the one on this computer when the switch is on, even with a key", () => expect(aiEngine({ LOCAL_CLAUDE: "on", ANTHROPIC_API_KEY: "k", NODE_ENV: "development" })?.via).toBe("local"));
  it("uses the API once the switch is off", () => expect(aiEngine({ LOCAL_CLAUDE: "off", ANTHROPIC_API_KEY: "k", NODE_ENV: "development" })?.via).toBe("api"));
  it("never uses the local one on a server", () => {
    expect(aiEngine({ LOCAL_CLAUDE: "on", NODE_ENV: "production" })).toBeNull();
    expect(aiEngine({ LOCAL_CLAUDE: "on", ANTHROPIC_API_KEY: "k", NODE_ENV: "production" })?.via).toBe("api");
  });
  it("is off with neither", () => expect(aiEngine({ NODE_ENV: "development" })).toBeNull());
});

describe("answers become suggestions", () => {
  it("names only people who were offered", () => {
    expect(people.idOf("p2")).toBe("u-john");
    expect(people.idOf("P9")).toBeNull();
    expect(people.idOf("John Brown")).toBeNull();
    expect(people.idOf(null)).toBeNull();
  });
  it("empties a date the project can't use", () => {
    expect(dayWithin("2027-02-01", range)).toBe("2027-02-01");
    for (const bad of ["2027-01-10", "2027-05-01", "2027-02-30", "February", null]) expect(dayWithin(bad, range)).toBe("");
    expect(dayWithin("2030-01-01", { start: "2027-01-11", end: null })).toBe("2030-01-01");
  });
  it("keeps a manager once, and drops an end before the start", () => {
    const p = toProject({ name: "Portal", description: "x", startDate: "2027-02-01", endDate: "2027-01-01", managers: [{ person: "P1", reason: "a" }, { person: "P1", reason: "b" }, { person: "P7", reason: "c" }], questions: ["", "When?"] }, people);
    expect(p).toMatchObject({ startDate: "2027-02-01", endDate: "", managers: [{ id: "u-tommy", reason: "a" }], questions: ["When?"] });
  });
  it("leaves out a deliverable the project already has, and what is left can be saved", () => {
    const items = toDeliverables({ deliverables: [{ title: "Login ", description: "", dueDate: null, source: "" }, { title: "Reports", description: "d", dueDate: "2027-03-01", source: "s" }] }, range, ["login"]);
    expect(items.map((i) => i.title)).toEqual(["Reports"]);
    expect(deliverablesDraft.safeParse({ items }).success).toBe(true);
  });
  it("turns deliverable codes back into titles", () => {
    const team = toTeam({ team: [{ person: "P2", reason: "r", deliverables: ["D2", "d1", "D9", "Reports"] }], gaps: [] }, people, [{ title: "Login" }, { title: "Reports" }]);
    expect(team.items[0]).toMatchObject({ userId: "u-john", covers: ["Reports", "Login"] });
  });
  it("leaves a task without a person when the answer names nobody we know", () => {
    const t = toTasks({ owner: "P5", ownerReason: "", tasks: [{ title: "Build", description: "", person: "P3", reason: "", dueDate: "2027-09-01" }] }, people, range, []);
    expect(t.ownerId).toBe("");
    expect(t.items[0]).toMatchObject({ assigneeId: "", dueDate: "" });
  });
});

describe("finding a quote in the statement of work", () => {
  const sow = "4. Scope\nThe supplier will build a customer\nportal (web and mobile), with online  payments.";
  it("looks past line breaks, spaces, capitals and quote marks", () => {
    const at = findQuote(sow, "“The Supplier will build a customer portal (web and mobile)”")!;
    expect(sow.slice(at.start, at.end)).toBe("The supplier will build a customer\nportal (web and mobile)");
  });
  it("says so when it isn't there", () => {
    expect(findQuote(sow, "a chatbot")).toBeNull();
    expect(findQuote(sow, " “” ")).toBeNull();
  });
});

it("writing a description sends the notes, and says when it is for a subtask", () => {
  const base = { project: { name: "Portal", client: "Telmid", start: "2027-01-11", end: null, today: "2027-01-12" }, deliverable: { title: "Login", description: null }, title: "Reset email", notes: " link lasts 1 hour ", others: [], sow: "" };
  const task = descriptionQuestion({ ...base, parent: null });
  expect(task.prompt).toContain("<notes>\nlink lasts 1 hour\n</notes>");
  expect(task.system).toContain("description of one task,");
  const sub = descriptionQuestion({ ...base, parent: { title: "Back end", description: null } });
  expect(sub.system).toContain("description of one subtask,");
  expect(sub.prompt).toContain("Part of the task: Back end");
});

it("every answer's shape is closed, as the API asks", () => {
  for (const schema of [projectAnswer, deliverablesAnswer, teamAnswer, tasksAnswer, subtasksAnswer, descriptionAnswer]) {
    expect(z.toJSONSchema(schema)).toMatchObject({ type: "object", additionalProperties: false });
  }
});
