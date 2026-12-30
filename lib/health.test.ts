import { describe, expect, it } from "vitest";
import { healthOf, troubles, verdict, worstFirst, type HealthInput } from "@/lib/health";

const today = "2027-01-15";
type D = HealthInput["deliverables"][number];
type T = D["tasks"][number];
const task = (id: string, over: Partial<T> = {}): T => ({ id, title: id, dueDate: "2027-01-20", status: "todo", blockedReason: null, assigneeName: "Kemar", subtasks: [], ...over });
const deliverable = (id: string, tasks: T[], over: Partial<D> = {}): D => ({ id, title: id, dueDate: "2027-01-31", ownerName: "Simone", state: "open", tasks, ...over });
const run = (deliverables: D[], over: Partial<HealthInput["project"]> = {}, teamSize = 3) =>
  healthOf({ project: { id: "p", status: "active", startDate: "2026-12-01", endDate: "2027-03-01", managerId: "m", ...over }, teamSize, deliverables, today });

describe("project health", () => {
  it("is on track when nothing is late, blocked or missing", () => {
    const h = run([deliverable("a", [task("t1", { status: "done", dueDate: "2027-01-02" }), task("t2")])]);
    expect(h).toMatchObject({ health: "on_track", todo: [], work: { done: 1, overdue: 0, total: 2 }, next: { title: "a", dueDate: "2027-01-31" } });
  });

  it("something due today is not late yet", () => {
    expect(run([deliverable("a", [task("t", { dueDate: today })], { dueDate: today })]).health).toBe("on_track");
  });

  it("a late deliverable is off track, and says what is still open instead of listing its tasks again", () => {
    const h = run([deliverable("a", [task("t1", { status: "done" }), task("t2", { dueDate: "2027-01-05" })], { dueDate: "2027-01-08" })]);
    expect(h.health).toBe("off_track");
    expect(h.todo.map((t) => t.what)).toEqual(["Deliver a"]);
    expect(h.todo[0].why).toBe("Was due Fri 8 Jan, 7 days ago. Still open: t2 (Kemar).");
    expect(troubles(h)).toBe("1 deliverable late, 1 task late");
  });

  it("a blocked task is off track, a blocked subtask too", () => {
    expect(run([deliverable("a", [task("t", { status: "blocked", blockedReason: "No access" })])])).toMatchObject({ health: "off_track", todo: [{ what: "Unblock t", why: "No access", who: "Kemar" }] });
    expect(run([deliverable("a", [task("t", { subtasks: [task("s", { status: "blocked" })] })])]).health).toBe("off_track");
  });

  it("a late task needs attention; its late subtask is not a second delay", () => {
    const h = run([deliverable("a", [task("t", { dueDate: "2027-01-10", subtasks: [task("s", { dueDate: "2027-01-09" })] })])]);
    expect(h).toMatchObject({ health: "attention", counts: { lateTasks: 1 }, work: { overdue: 1, total: 1 } });
    expect(h.todo.map((t) => t.what)).toEqual(["Finish t"]);
    // A late subtask of a task that isn't late itself still counts.
    expect(run([deliverable("a", [task("t", { subtasks: [task("s", { dueDate: "2027-01-09" })] })])])).toMatchObject({ health: "attention", work: { overdue: 1 }, todo: [{ what: "Finish s", where: "t, a" }] });
  });

  it("a project with nothing to run on needs attention", () => {
    const h = run([], { managerId: null }, 0);
    expect(h.health).toBe("attention");
    expect(h.todo.map((t) => t.key)).toEqual(["manager", "team", "plan"]);
    expect(h.work.total).toBe(0);
  });

  it("one that starts later is not started, and is not asked for people months ahead", () => {
    expect(run([], { status: "planned", startDate: "2027-04-01", endDate: null }, 0)).toMatchObject({ health: "not_started", todo: [] });
    expect(run([], { status: "planned", startDate: "2027-01-20", endDate: null }, 0).health).toBe("attention");
  });

  it("past its end date with work open is off track; with everything delivered it can be closed", () => {
    expect(run([deliverable("a", [task("t")])], { endDate: "2027-01-10" })).toMatchObject({ health: "off_track", todo: [{ key: "end" }] });
    const done = run([deliverable("a", [task("t", { status: "done" })], { state: "done", dueDate: "2027-01-02" })], { endDate: "2027-01-10" });
    expect(done).toMatchObject({ health: "on_track", todo: [{ key: "close" }], next: null });
  });

  it("all tasks done but not ticked asks for the tick", () => {
    expect(run([deliverable("a", [task("t", { status: "done" })])])).toMatchObject({ health: "on_track", todo: [{ what: "Mark a delivered" }] });
  });

  it("a task due soon without a person is raised", () => {
    expect(run([deliverable("a", [task("t", { assigneeName: null })])]).todo.map((t) => t.what)).toEqual(["Give t to someone"]);
    expect(run([deliverable("a", [task("t", { assigneeName: null, dueDate: "2027-02-20" })])]).todo).toEqual([]);
  });

  it("the verdict reads as a sentence", () => {
    expect(verdict([])).toBe("No running projects.");
    expect(verdict(["off_track"])).toBe("The one running project is off track.");
    expect(verdict(["attention"])).toBe("The one running project needs attention.");
    expect(verdict(["on_track", "not_started"])).toBe("All 2 projects are okay.");
    expect(verdict(["attention", "on_track"])).toBe("1 of 2 projects needs attention. Nothing is off track.");
    expect(verdict(["off_track", "off_track", "attention", "on_track"])).toBe("2 of 4 projects are off track, and 1 more needs attention.");
  });

  it("lists the worst first", () => {
    const ok = run([deliverable("a", [task("t")])]);
    const off = run([deliverable("a", [task("t")], { dueDate: "2027-01-01" })]);
    expect(worstFirst([{ name: "A", health: ok }, { name: "B", health: off }]).map((r) => r.name)).toEqual(["B", "A"]);
  });
});
