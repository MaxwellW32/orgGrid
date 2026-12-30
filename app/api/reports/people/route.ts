import { peopleReport, sinceFor } from "@/lib/dal/reports";
import { getScope } from "@/lib/dal/scope";
import { canSeeReports } from "@/lib/permissions";
import { getViewer } from "@/lib/viewer";

const cell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/** The engineers' track record as CSV, for what the pickers are set to as on the page: /api/reports/people?range=30|90|365|all */
export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer || !canSeeReports(viewer)) return new Response("Not found", { status: 404 });
  const range = sinceFor(new URL(request.url).searchParams.get("range") ?? undefined);
  const rows = await peopleReport(range.since, await getScope(viewer));
  const header = ["Name", "Title", "Role", "Delivered", "On time", "Late", "No due date", "On-time rate %", "Average days late", "Open now", "Overdue now"];
  const lines = [header, ...rows.map((r) => [r.name, r.title, r.role, r.delivered, r.onTime, r.late, r.noDue, r.onTimeRate, r.averageDaysLate, r.openNow, r.overdueNow])];
  const body = lines.map((line) => line.map(cell).join(",")).join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="engineer-track-record-${range.key}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
