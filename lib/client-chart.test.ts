import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dummyPicture, peopleOn, previewOf, type ChartBranch } from "@/lib/client-chart";

const person = (id: string) => ({ id, name: id, role: "Engineer" });
const branch = (id: string, size: number, manager: string | null = `m-${id}`): ChartBranch => ({
  projectId: id,
  projectName: id,
  manager: manager ? person(manager) : null,
  team: Array.from({ length: size }, (_, i) => person(`${id}-${i}`)),
});

describe("client's organization chart", () => {
  it("counts each person once, and nobody for a project without a manager", () => {
    expect(peopleOn([branch("a", 2, "grace"), branch("b", 3, "grace"), branch("c", 0, null)])).toBe(6);
    expect(peopleOn([])).toBe(0);
  });

  it("previews at most three projects and six people under them", () => {
    expect(previewOf([branch("a", 9)])[0]!.team).toHaveLength(6);
    expect(previewOf([branch("a", 9), branch("b", 1)]).map((b) => b.team.length)).toEqual([3, 1]);
    expect(previewOf(["a", "b", "c", "d"].map((id) => branch(id, 5))).map((b) => b.team.length)).toEqual([2, 2, 2]);
    expect(previewOf([])).toEqual([]);
  });

  it("gives a person the same picture every time, one that exists", () => {
    for (let i = 0; i < 200; i++) {
      expect(dummyPicture(`person-${i}`)).toBe(dummyPicture(`person-${i}`));
      expect(existsSync(`public${dummyPicture(`person-${i}`)}`)).toBe(true);
    }
  });
});
