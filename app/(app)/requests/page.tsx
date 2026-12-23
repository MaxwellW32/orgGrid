import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ApproveDecline, WithdrawButton } from "@/components/staffing-forms";
import { Empty, PageHeader, RequestStatusBadge, Section } from "@/components/ui";
import { formatDay, formatMoment } from "@/lib/dates";
import { listRequests, type RequestRow } from "@/lib/dal/requests";
import { canStaff, canWithdrawRequest, type Viewer } from "@/lib/permissions";
import { requireViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Requests" };

export default async function RequestsPage() {
  const viewer = await requireViewer();
  if (viewer.role === "staff") redirect("/home");
  const [pending, decided] = await Promise.all([listRequests(viewer, ["pending"]), listRequests(viewer, ["approved", "declined", "withdrawn"])]);
  return (
    <>
      <PageHeader
        title="Staffing requests"
        subtitle={canStaff(viewer) ? "Managers ask for people; you approve (which books them) or decline with a reason." : "The people you asked for, and what HR decided."}
        actions={
          viewer.role === "manager" ? (
            <Link className="btn btn-primary" href="/find">
              Find people
            </Link>
          ) : null
        }
      />
      <Section title={`Waiting (${pending.length})`}>{pending.length ? <RequestTable rows={pending} viewer={viewer} /> : <Empty>Nothing waiting.</Empty>}</Section>
      <Section title="Decided">{decided.length ? <RequestTable rows={decided} viewer={viewer} /> : <Empty>Nothing decided yet.</Empty>}</Section>
    </>
  );
}

function RequestTable({ rows, viewer }: { rows: RequestRow[]; viewer: Viewer }) {
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Person</th>
            <th>Project</th>
            <th>Dates</th>
            <th>Asked by</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <Link className="link" href={`/people/${r.userId}`}>
                  {r.personName}
                </Link>
                <div className="text-xs text-muted">{r.personTitle}</div>
              </td>
              <td>
                <Link className="link" href={`/projects/${r.projectId}`}>
                  {r.projectName}
                </Link>
                <div className="text-xs text-muted">{r.organizationName}</div>
              </td>
              <td className="whitespace-nowrap">
                {formatDay(r.startDate)} – {r.endDate ? formatDay(r.endDate) : "project end"}
              </td>
              <td>
                {r.requestedByName ?? "—"}
                <div className="text-xs text-muted">{formatMoment(r.createdAt)}</div>
                {r.note ? <div className="text-xs">“{r.note}”</div> : null}
              </td>
              <td>
                <RequestStatusBadge status={r.status} />
                {r.decidedByName ? <div className="mt-1 text-xs text-muted">by {r.decidedByName}</div> : null}
                {r.decisionNote ? <div className="text-xs">“{r.decisionNote}”</div> : null}
              </td>
              <td>
                {r.status === "pending" && canStaff(viewer) ? <ApproveDecline requestId={r.id} /> : null}
                {r.status === "pending" && !canStaff(viewer) && canWithdrawRequest(viewer, r) ? <WithdrawButton requestId={r.id} /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
