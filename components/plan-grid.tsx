import Link from "next/link";
import { WeekStateBadge } from "@/components/ui";
import { formatWeek, type Day } from "@/lib/dates";
import type { PlanRow } from "@/lib/dal/plan";

const cellTone = { free: "bg-free-soft/60", on_track: "", at_risk: "bg-warn-soft/60", overdue: "bg-danger-soft/70" } as const;

/** People down the side, weeks across. Every cell names its state in words, not just a colour. */
export function PlanGrid({ weeks, rows, thisWeek }: { weeks: Day[]; rows: PlanRow[]; thisWeek: Day }) {
  if (rows.length === 0) return <p className="px-4 py-6 text-center text-sm text-muted">Nobody matches.</p>;
  return (
    <div className="max-h-[70vh] overflow-auto">
      <table className="table min-w-max">
        <thead className="sticky top-0 z-10">
          <tr>
            <th className="sticky left-0 z-20 bg-page">Person</th>
            {weeks.map((w) => (
              <th key={w} className={w === thisWeek ? "!bg-brand !text-white" : ""}>
                {w === thisWeek ? "This week" : `w/c ${formatWeek(w)}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.person.id}>
              <td className="sticky left-0 z-10 bg-surface">
                <Link className="link" href={`/reports/people/${row.person.id}`}>
                  {row.person.name}
                </Link>
                <div className="text-xs text-muted">{row.person.role === "manager" ? "Manager" : row.person.title}</div>
              </td>
              {row.cells.map((cell) => (
                <td key={cell.weekStart} className={`min-w-36 ${cellTone[cell.state]} ${cell.weekStart === thisWeek ? "border-x-2 border-x-[#D8DDEC]" : ""}`}>
                  <WeekStateBadge state={cell.state} />
                  {cell.projects.length ? (
                    <div className="mt-1 text-xs font-semibold">
                      {cell.projects.map((p) => (
                        <div key={p.id} className="max-w-40 truncate" title={p.name}>
                          {p.name}
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {cell.due || cell.done ? (
                    <div className="mt-0.5 text-xs text-muted">
                      {cell.due ? `${cell.due} due` : ""}
                      {cell.due && cell.done ? " · " : ""}
                      {cell.done ? `${cell.done} done${cell.late ? ` (${cell.late} late)` : ""}` : ""}
                    </div>
                  ) : null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
