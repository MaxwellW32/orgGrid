"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { uploadSow } from "@/actions/organizations";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { SowInput } from "@/components/sow-input";

export function SowStep({ projectId, text, fileName }: { projectId: string; text: string; fileName: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(text);
  return (
    <ActionForm action={uploadSow} onDone={() => router.push(`/projects/${projectId}/setup?step=deliverables`)}>
      <input type="hidden" name="projectId" value={projectId} />
      <div className="p-4">
        <SowInput text={value} onText={setValue} savedFile={fileName} rows={20} />
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line p-4">
        <SubmitButton>Save and go on</SubmitButton>
        <span className="text-sm text-muted">{fileName ? "A new file is kept as a newer version. The current one stays too." : "The manager and the team can read it."}</span>
      </div>
    </ActionForm>
  );
}
