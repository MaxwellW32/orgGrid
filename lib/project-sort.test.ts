import { describe, expect, it } from "vitest";
import { sortFrom, sortProjects } from "@/lib/project-sort";

const projects = [
  { name: "Portal", status: "closed" as const, organizationName: "Acme", managerName: "Tommy" },
  { name: "App", status: "planned" as const, organizationName: "Zenith", managerName: null },
  { name: "Billing", status: "active" as const, organizationName: "Acme", managerName: "Grace" },
];
const names = (...args: [Parameters<typeof sortProjects>[1], Parameters<typeof sortProjects>[2]]) => sortProjects(projects, ...args).map((p) => p.name);

describe("sorting projects", () => {
  it("sorts by name, both ways", () => {
    expect(names("name", "asc")).toEqual(["App", "Billing", "Portal"]);
    expect(names("name", "desc")).toEqual(["Portal", "Billing", "App"]);
  });
  it("sorts by status: in progress, planned, completed", () => {
    expect(names("status", "asc")).toEqual(["Billing", "App", "Portal"]);
  });
  it("sorts by client, then by name within a client", () => {
    expect(names("client", "asc")).toEqual(["Billing", "Portal", "App"]);
    expect(names("client", "desc")).toEqual(["App", "Billing", "Portal"]);
  });
  it("keeps projects without a manager last, both ways", () => {
    expect(names("manager", "asc")).toEqual(["Billing", "Portal", "App"]);
    expect(names("manager", "desc")).toEqual(["Portal", "Billing", "App"]);
  });
  it("falls back to name for an unknown sort", () => {
    expect(sortFrom("nonsense")).toBe("name");
    expect(sortFrom("client")).toBe("client");
  });
});
