import { describe, expect, it } from "vitest";
import { ROLES } from "@/lib/constants";
import { navFor, type Viewer } from "@/lib/permissions";
import { PICKERS, tourFor } from "@/lib/tour";

const viewer = (role: Viewer["role"]) => ({ userId: "u1", name: "Test Person", email: "test@planhr.test", role }) as Viewer;

describe("first-time walkthrough", () => {
  it("starts at Home and only points at things in that role's menu", () => {
    for (const role of ROLES) {
      const steps = tourFor(viewer(role));
      const menu = navFor(viewer(role)).map((item) => item.href);
      expect(steps[0]!.href).toBe("/home");
      expect(steps.length).toBeGreaterThan(3);
      for (const step of steps) if (step.href !== PICKERS) expect(menu).toContain(step.href);
      expect(steps.some((step) => step.href === PICKERS)).toBe(role !== "staff");
    }
  });

  it("offers staff their own record, and only admins the admin screen", () => {
    expect(tourFor(viewer("staff")).map((s) => s.href)).toContain("/reports/people/u1");
    for (const role of ROLES) expect(tourFor(viewer(role)).some((s) => s.href === "/admin")).toBe(role === "admin");
  });
});

describe("menu", () => {
  it("has My tasks only for people who can be given tasks", () => {
    for (const role of ROLES) expect(navFor(viewer(role)).some((i) => i.href === "/my-tasks")).toBe(role === "staff" || role === "manager");
  });

  it("has Clients and Projects for everyone, once each", () => {
    for (const role of ROLES) {
      const hrefs = navFor(viewer(role)).map((item) => item.href);
      for (const page of ["/organizations", "/projects"]) expect(hrefs.filter((href) => href === page)).toHaveLength(1);
    }
  });

  it("gives HR and admins requests on Home and one weekly schedule", () => {
    for (const role of ["hr", "admin"] as const) {
      const menu = navFor(viewer(role));
      const hrefs = menu.map((item) => item.href);
      expect(hrefs).toContain("/home");
      expect(menu.filter((item) => item.label === "Weekly schedule").map((item) => item.href)).toEqual(["/plan"]);
      expect(hrefs).not.toContain("/requests");
    }
  });
});
