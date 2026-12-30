import { describe, expect, it } from "vitest";
import { EVERYTHING, inScope, matches, pageAfterPick, parseScopeCookie, recentFirst, scopeCookie, validScope } from "@/lib/scope";

const clients = [{ id: "c1" }, { id: "c2" }];
const projects = [
  { id: "p1", organizationId: "c1" },
  { id: "p2", organizationId: "c1" },
  { id: "p3", organizationId: "c2" },
];
const client = { clientId: "c1", projectId: null };
const project = { clientId: "c1", projectId: "p1" };

describe("what the pickers are set to", () => {
  it("comes back from the cookie, for the person who chose it only", () => {
    for (const scope of [EVERYTHING, client, project]) expect(parseScopeCookie("u1", scopeCookie("u1", scope))).toEqual(scope);
    expect(parseScopeCookie("u2", scopeCookie("u1", client))).toEqual(EVERYTHING);
    expect(parseScopeCookie("u1", undefined)).toEqual(EVERYTHING);
    expect(parseScopeCookie("u1", "nonsense")).toEqual(EVERYTHING);
  });

  it("never points at something the person can't pick", () => {
    expect(validScope(project, clients, projects)).toEqual(project);
    expect(validScope({ clientId: "c2", projectId: "p1" }, clients, projects)).toEqual(project);
    expect(validScope({ clientId: "c1", projectId: "gone" }, clients, projects)).toEqual(client);
    expect(validScope({ clientId: "gone", projectId: null }, clients, projects)).toEqual(EVERYTHING);
  });

  it("narrows a list of projects", () => {
    const ids = (scope: typeof EVERYTHING) => projects.filter(inScope(scope)).map((p) => p.id);
    expect(ids(EVERYTHING)).toEqual(["p1", "p2", "p3"]);
    expect(ids(client)).toEqual(["p1", "p2"]);
    expect(ids(project)).toEqual(["p1"]);
  });
});

describe("where a choice leads", () => {
  it("stays on a page that follows the pickers", () => {
    for (const page of ["/home", "/projects", "/reports", "/plan", "/requests", "/my-tasks"]) {
      expect(pageAfterPick(page, client)).toBeNull();
      expect(pageAfterPick(page, EVERYTHING)).toBeNull();
    }
    expect(pageAfterPick("/reports", project)).toBeNull();
  });

  it("opens a project from Home, the projects and any page that can't show it", () => {
    for (const page of ["/home", "/projects", "/projects/p2", "/people", "/organizations/c1"]) expect(pageAfterPick(page, project)).toBe("/projects/p1");
  });

  it("shows a client from a page that can't", () => {
    expect(pageAfterPick("/people", client)).toBe("/home");
    expect(pageAfterPick("/organizations", client)).toBe("/home");
    expect(pageAfterPick("/organizations/c2", client)).toBe("/organizations/c1");
    expect(pageAfterPick("/projects/p3/board", client)).toBe("/projects");
    expect(pageAfterPick("/tasks/t1", EVERYTHING)).toBe("/projects");
    expect(pageAfterPick("/people", EVERYTHING)).toBeNull();
  });
});

describe("the list in a picker", () => {
  it("finds every typed word, in any order, with or without accents", () => {
    expect(matches("bank north", "Northshore Bank")).toBe(true);
    expect(matches(" cafe ", "Café Blue")).toBe(true);
    expect(matches("", "Anything", null)).toBe(true);
    expect(matches("bank south", "Northshore Bank")).toBe(false);
  });

  it("puts the recent ones first once the list has to scroll", () => {
    const items = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id }));
    const { recent, rest } = recentFirst(items, ["e", "gone", "b"]);
    expect(recent.map((i) => i.id)).toEqual(["e", "b"]);
    expect(rest.map((i) => i.id)).toEqual(["a", "c", "d", "f"]);
    expect(recentFirst(items.slice(0, 4), ["d"])).toEqual({ recent: [], rest: items.slice(0, 4) });
  });
});
