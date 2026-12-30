import { ApproveDecline, WithdrawButton } from "@/components/staffing-forms";
import { LinkIf, RequestStatusBadge } from "@/components/ui";
import { formatDay } from "@/lib/dates";
import type { RequestRow } from "@/lib/dal/requests";
import { canStaff, canWithdrawRequest, type Viewer } from "@/lib/permissions";

/** Who is asked for, for which client's project, from when, and what can be done about it. */
export function RequestList({ rows, viewer, canOpen }: { rows: RequestRow[]; viewer: Viewer; canOpen: (projectId: string) => boolean }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 px-4 py-4">
          <div className="min-w-0 flex-1 basis-80">
            <div>
              <LinkIf ok href={`/people/${r.userId}`}>
                {r.personName}
              </LinkIf>
              <span className="text-muted"> · {r.personTitle}</span>
            </div>
            <div className="mt-1 text-sm">
              For{" "}
              <LinkIf ok={canOpen(r.projectId)} href={`/projects/${r.projectId}`} className="link-project">
                {r.projectName}
              </LinkIf>
              <span className="text-muted"> · {r.organizationName}</span>
            </div>
            <div className="text-sm text-muted">
              From {formatDay(r.startDate)} {r.endDate ? `to ${formatDay(r.endDate)}` : "until the project ends"}
            </div>
            <div className="mt-2 text-sm text-muted">
              {r.requestedByName ?? "Someone"} asked{r.note ? `: “${r.note}”` : ""}
            </div>
            {r.decisionNote ? (
              <div className="text-sm text-muted">
                {r.decidedByName ?? "HR"} answered: “{r.decisionNote}”
              </div>
            ) : null}
          </div>
          {r.status !== "pending" ? (
            <div className="text-right">
              <RequestStatusBadge status={r.status} />
              {r.decidedByName ? <div className="mt-1 text-xs text-muted">by {r.decidedByName}</div> : null}
            </div>
          ) : canStaff(viewer) ? (
            <ApproveDecline requestId={r.id} person={r.personName} />
          ) : (
            <div className="flex items-center gap-3">
              <RequestStatusBadge status={r.status} />
              {canWithdrawRequest(viewer, r) ? <WithdrawButton requestId={r.id} /> : null}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
