import { describe, expect, it } from "vitest";
import { wayBack, type Visit } from "@/lib/back";

const trail = (...paths: (string | null)[]): Visit[] => paths.map((path, i) => ({ key: `k${i}`, url: path && `https://planhr.test${path}` }));
const back = (paths: (string | null)[], starts: string[] = [], index = paths.length - 1) => wayBack(trail(...paths), index, starts);

describe("wayBack", () => {
  it("names the page before this one", () => {
    expect(back(["/home", "/organizations/a"])).toEqual({ steps: 1, href: "/home", label: "Home" });
    expect(back(["/home", "/reports", "/projects/p"])).toEqual({ steps: 1, href: "/reports", label: "Reports" });
    expect(back(["/projects/p", "/tasks/t"])?.label).toBe("the project");
  });
  it("keeps the filters of the page it goes to", () => {
    expect(back(["/people?q=python", "/people/x"])?.href).toBe("/people?q=python");
  });
  it("skips the same page with another week, filter or place on it", () => {
    expect(back(["/home", "/plan", "/plan?week=2027-01-04", "/plan?week=2027-01-11"])).toEqual({ steps: 3, href: "/home", label: "Home" });
    expect(back(["/reports", "/projects/p", "/projects/p#deliverable-d"])?.steps).toBe(2);
  });
  it("has nothing to say on the first page, on Home, or right after signing in", () => {
    expect(back(["/projects/p"])).toBeNull();
    expect(back(["/reports", "/home"])).toBeNull();
    expect(back(["/reports", "/login", "/projects/p"])).toBeNull();
  });
  it("starts afresh from the menu, whatever was filtered since", () => {
    expect(back(["/home", "/reports"], ["k1"])).toBeNull();
    expect(back(["/home", "/reports", "/reports?view=people"], ["k1"])).toBeNull();
    // Pages opened from there do go back to it.
    expect(back(["/home", "/reports", "/projects/p"], ["k1"])?.label).toBe("Reports");
  });
  it("does not go back to a form that was sent", () => {
    expect(back(["/organizations/a", "/organizations/a/new-project", "/projects/p/setup"])).toEqual({ steps: 2, href: "/organizations/a", label: "the client" });
  });
  it("only looks behind, not at pages gone back from", () => {
    expect(back(["/home", "/organizations/a", "/projects/p"], [], 1)?.label).toBe("Home");
  });
  it("gives up where the browser hides an address", () => {
    expect(back([null, "/projects/p"])).toBeNull();
  });
});
