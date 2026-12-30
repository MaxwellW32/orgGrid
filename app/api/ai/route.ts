import { GuardError, guardMessage } from "@/lib/action-result";
import { AiError } from "@/lib/ai/ask";
import { isJob, runJob } from "@/lib/ai/jobs";
import { errorFields, log } from "@/lib/log";
import { getViewer } from "@/lib/viewer";

/** Asks AI for suggestions: { job, …what it needs }. Who may ask what is checked in lib/ai/jobs.ts. */
export async function POST(request: Request) {
  const no = (error: string, status: number) => Response.json({ ok: false, error }, { status });
  // Only this app's own pages send JSON here; another site's form can't.
  if (!request.headers.get("content-type")?.startsWith("application/json")) return no("Not found.", 404);
  const viewer = await getViewer();
  if (!viewer) return no("You need to sign in to do that.", 401);
  const { job, ...input } = ((await request.json().catch(() => null)) ?? {}) as { job?: unknown };
  if (!isJob(job)) return no("Not found.", 404);
  try {
    return Response.json({ ok: true, data: await runJob(viewer, job, input) });
  } catch (error) {
    if (error instanceof AiError) return no(error.message, 422);
    if (error instanceof GuardError) return no(guardMessage(error), 403);
    log.error("ai.job_failed", { job, ...errorFields(error) });
    return no("Something went wrong. Please try again.", 500);
  }
}
