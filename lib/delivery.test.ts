import { describe, expect, it } from "vitest";
import { finishedByWeek } from "@/lib/delivery";

describe("finished each week", () => {
  const at = (day: string) => new Date(`${day}T17:00:00Z`);

  it("counts each task in the week it was finished, against the due date it had then", () => {
    const rows = finishedByWeek(
      [
        { closedAt: at("2026-12-28"), dueAtClose: "2026-12-28" },
        { closedAt: at("2026-12-30"), dueAtClose: "2027-01-08" },
        { closedAt: at("2026-12-27"), dueAtClose: "2026-12-24" },
        { closedAt: at("2026-12-21"), dueAtClose: null },
        { closedAt: at("2026-11-02"), dueAtClose: null },
      ],
      "2026-12-30",
      3,
    );
    expect(rows).toEqual([
      { weekStart: "2026-12-14", onTime: 0, late: 0, noDue: 0 },
      { weekStart: "2026-12-21", onTime: 0, late: 1, noDue: 1 },
      { weekStart: "2026-12-28", onTime: 2, late: 0, noDue: 0 },
    ]);
  });

  it("goes by the day in Jamaica, not in London", () => {
    // Sunday night in Kingston is already Monday in London.
    const [before, now] = finishedByWeek([{ closedAt: new Date("2026-12-28T03:00:00Z"), dueAtClose: "2026-12-27" }], "2026-12-30", 2);
    expect(before!.onTime).toBe(1);
    expect(now!.onTime).toBe(0);
  });
});
