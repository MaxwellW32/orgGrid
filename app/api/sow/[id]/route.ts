import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sowDocuments } from "@/db/schema";
import { GuardError } from "@/lib/action-result";
import { loadProject } from "@/lib/dal/projects";
import { getViewer } from "@/lib/viewer";

/** Downloads a SOW document, to people who can see its project (404 for everyone else). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  const missing = () => new Response("Not found", { status: 404 });
  if (!viewer) return missing();
  const [doc] = await db.select().from(sowDocuments).where(eq(sowDocuments.id, id));
  if (!doc) return missing();
  try {
    await loadProject(viewer, doc.projectId);
  } catch (error) {
    if (error instanceof GuardError) return missing();
    throw error;
  }
  return new Response(new Uint8Array(doc.data), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Length": String(doc.size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
