"use client";

import { FileText, FileUp, LoaderCircle, X } from "lucide-react";
import { useRef, useState } from "react";
import { readSowFile } from "@/actions/planning";
import { LIMITS } from "@/lib/constants";

const TYPES = ".pdf,.doc,.docx,.txt,.md";

/**
 * The statement of work, as a file or as text: drop the contract and its words appear to check and correct, or paste
 * them. Submits `sow` (the file, when there is one) and `sowText`.
 */
export function SowInput({ text, onText, savedFile, rows = 14 }: { text: string; onText: (text: string) => void; /** The file it was read from last time. */ savedFile?: string | null; rows?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function take(chosen: File | undefined) {
    setProblem(null);
    if (!chosen) return;
    if (!TYPES.split(",").some((type) => chosen.name.toLowerCase().endsWith(type))) return drop("That kind of file can't be used. Choose a PDF, a Word document or a text file.");
    if (chosen.size > LIMITS.sowBytes) return drop("That file is over 10 MB.");
    setFile(chosen);
    setReading(true);
    const form = new FormData();
    form.set("sow", chosen);
    const result = await readSowFile(form).catch(() => ({ ok: false as const, error: "The file couldn't be read. Try again, or paste the text." }));
    setReading(false);
    if (result.ok) onText(result.data.text);
    else setProblem(result.error);
  }

  function drop(why: string | null) {
    if (input.current) input.current.value = "";
    setFile(null);
    setProblem(why);
  }

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (!event.dataTransfer.files.length || !input.current) return;
        input.current.files = event.dataTransfer.files;
        void take(event.dataTransfer.files[0]);
      }}
    >
      <label className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center has-focus-visible:outline-2 has-focus-visible:outline-brand ${over ? "border-brand bg-brand-soft" : "border-glacier bg-page hover:border-brand hover:bg-brand-soft"}`}>
        <FileUp aria-hidden size={28} className="text-brand" />
        <span className="font-semibold">
          Drop the statement of work here, or <span className="text-brand underline">choose a file</span>
        </span>
        <span className="text-sm text-muted">PDF, Word or text, up to 10 MB</span>
        <input ref={input} className="sr-only" type="file" name="sow" accept={TYPES} onChange={(e) => void take(e.target.files?.[0])} />
      </label>

      {file || savedFile ? (
        <div className="mt-3 flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm">
          {reading ? <LoaderCircle aria-hidden size={18} className="shrink-0 animate-spin text-brand motion-reduce:animate-none" /> : <FileText aria-hidden size={18} className="shrink-0 text-brand" />}
          <span className="min-w-0 flex-1 break-words">
            <strong>{file?.name ?? savedFile}</strong> <span className="text-muted">{reading ? "Reading it…" : file ? "Will be kept with the project" : "Kept with the project"}</span>
          </span>
          {file && !reading ? (
            <button type="button" className="-m-1 rounded-md p-2 text-muted hover:text-brand" aria-label={`Remove ${file.name}`} onClick={() => drop(null)}>
              <X aria-hidden size={18} />
            </button>
          ) : null}
        </div>
      ) : null}
      {problem ? (
        <p role="alert" className="mt-3 rounded-md bg-warn-soft px-3 py-2 text-sm font-semibold text-warn">
          {problem}
        </p>
      ) : null}

      <label className="mt-4 block">
        <span className="label flex items-baseline justify-between gap-3">
          {file || savedFile ? "What it says" : "Or paste the text"}
          <span className="text-xs font-normal">{words ? `${words.toLocaleString("en")} words` : ""}</span>
        </span>
        <textarea className="input resize-y" name="sowText" rows={rows} maxLength={LIMITS.sowText} value={text} onChange={(e) => onText(e.target.value)} placeholder="Paste the statement of work here: what is being delivered, by when, and what the client expects." />
      </label>
    </div>
  );
}
