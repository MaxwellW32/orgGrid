import { Empty } from "@/components/ui";
import { formatMoment } from "@/lib/dates";
import type { AuditRow } from "@/lib/dal/audit";

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Who changed what, when, before → after. Append-only, newest first. */
export function History({ rows, showEntity = false }: { rows: AuditRow[]; showEntity?: boolean }) {
  if (rows.length === 0) return <Empty>No history yet.</Empty>;
  return (
    <ol className="divide-y divide-line">
      {rows.map((row) => {
        const before = (row.before ?? {}) as Record<string, unknown>;
        const after = (row.after ?? {}) as Record<string, unknown>;
        const keys = row.action === "edited" || row.action === "changed" ? Object.keys(after) : [];
        return (
          <li key={row.id} className="px-4 py-2.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span>
                <strong>{row.actorName ?? "Someone"}</strong> · {row.summary}
              </span>
              <time className="text-xs text-muted" dateTime={new Date(row.at).toISOString()}>
                {formatMoment(row.at)}
                {showEntity ? ` · ${row.entityType}` : ""}
              </time>
            </div>
            {row.reason ? <div className="mt-0.5 text-muted">Reason: “{row.reason}”</div> : null}
            {keys.length ? (
              <ul className="mt-1 space-y-0.5 text-xs text-muted">
                {keys.map((key) => (
                  <li key={key}>
                    {key}: <span className="line-through">{show(before[key])}</span> → <span className="text-ink">{show(after[key])}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
