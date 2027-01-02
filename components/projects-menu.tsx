"use client";

import { ChevronDown } from "lucide-react";
import { useId, useRef, useState } from "react";
import { place, useFollow } from "@/components/popover";
import { LinkIf } from "@/components/ui";
import { plural } from "@/lib/health";

const WIDTH = 288;

/** A client's projects in a drop-down, each with its manager. The browser's own popover, so no table can cut it off. */
export function ProjectsMenu({ client, projects }: { client: string; projects: { id: string; name: string; managerName: string | null; open: boolean }[] }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useFollow(open, menu, button, WIDTH);
  return (
    <>
      <button ref={button} type="button" popoverTarget={id} aria-expanded={open} aria-label={`${plural(projects.length, "project")} for ${client}`} className="btn btn-sm">
        {plural(projects.length, "project")}
        <ChevronDown aria-hidden size={16} className={open ? "rotate-180" : ""} />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        className="fixed inset-auto m-0 max-h-72 w-72 overflow-y-auto rounded-lg border border-line bg-surface text-left text-sm font-normal text-ink shadow-[0_18px_44px_color-mix(in_srgb,var(--color-ink)_20%,transparent)]"
        onBeforeToggle={(event) => {
          const opening = event.newState === "open";
          if (opening && button.current) place(event.currentTarget, button.current, WIDTH);
          setOpen(opening);
        }}
      >
        <ul className="divide-y divide-line">
          {projects.map((p) => (
            <li key={p.id} className="px-4 py-3">
              <LinkIf ok={p.open} href={`/projects/${p.id}`} className="link-project">
                {p.name}
              </LinkIf>
              <span className="block text-muted">{p.managerName ?? "No manager yet"}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
