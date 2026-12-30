"use client";

import { Check, ChevronsUpDown, FolderKanban, Layers, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useOptimistic, useRef, useState, useSyncExternalStore, useTransition, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { pickScope } from "@/actions/scope";
import { HealthBadge } from "@/components/health";
import { ERR } from "@/lib/action-result";
import type { ClientChoice, ProjectChoice } from "@/lib/dal/scope";
import { plural } from "@/lib/health";
import { PICKERS } from "@/lib/tour";
import { EVERYTHING, matches, pageAfterPick, recentFirst, type Scope } from "@/lib/scope";

// The two pickers at the top left: which client, and which of its projects, the pages show (lib/scope.ts).

/* What this person used lately, newest first. Theirs on this browser only (localStorage), so nothing is saved about it. */
const RECENT_KEPT = 8;
const RECENT_EVENT = "planhr:recent";
const recentKey = (kind: "clients" | "projects", userId: string) => `recent-${kind}:${userId}`;

function readRecent(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function remember(key: string, id: string) {
  const ids = readRecent(key).split(",").filter(Boolean);
  if (ids[0] === id) return;
  try {
    localStorage.setItem(key, [id, ...ids.filter((other) => other !== id)].slice(0, RECENT_KEPT).join(","));
  } catch {
    return; // Storage is off: the list stays in name order.
  }
  window.dispatchEvent(new Event(RECENT_EVENT));
}

function onRecent(changed: () => void) {
  window.addEventListener(RECENT_EVENT, changed);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(RECENT_EVENT, changed);
    window.removeEventListener("storage", changed);
  };
}

const useRecent = (key: string): string[] =>
  useSyncExternalStore(
    onRecent,
    () => readRecent(key),
    () => "",
  )
    .split(",")
    .filter(Boolean);

/** Saves a choice and goes where it shows. `show` runs at once, before the page has caught up. */
function usePick(show?: (scope: Scope) => void) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const pick = (scope: Scope) =>
    start(async () => {
      show?.(scope);
      try {
        await pickScope(scope);
      } catch {
        toast.error(ERR.server);
        return;
      }
      const to = pageAfterPick(pathname, scope);
      if (to) start(() => router.push(to));
    });
  return { pending, pick };
}

/** Something that picks a client when pressed: its card on Home. */
export function PickClient({ clientId, className, children }: { clientId: string; className: string; children: ReactNode }) {
  const { pending, pick } = usePick();
  return (
    <button type="button" className={`${className} ${pending ? "opacity-60" : ""}`} aria-busy={pending} onClick={() => pick({ clientId, projectId: null })}>
      {children}
    </button>
  );
}

function Tile({ name }: { name: string }) {
  return (
    <span aria-hidden className="grid size-6.5 shrink-0 place-items-center rounded-md bg-brand text-sm font-semibold text-white">
      {[...name.trim()][0]?.toUpperCase()}
    </span>
  );
}

function IconTile({ icon: Icon }: { icon: typeof Layers }) {
  return (
    <span aria-hidden className="grid size-6.5 shrink-0 place-items-center rounded-md bg-brand-soft text-brand">
      <Icon size={17} />
    </span>
  );
}

export function ScopePicker({ userId, clients, projects, value }: { userId: string; clients: ClientChoice[]; projects: ProjectChoice[]; value: Scope }) {
  const pathname = usePathname();
  const [shown, show] = useOptimistic(value);
  const { pending, pick } = usePick(show);
  const [open, setOpen] = useState<"client" | "project" | null>(null);
  const recentClients = useRecent(recentKey("clients", userId));
  const recentProjects = useRecent(recentKey("projects", userId));

  // Picking something counts as using it, and so does opening its page.
  const [, section, pageId] = pathname.split("/");
  const usedProject = projects.find((p) => p.id === (section === "projects" ? pageId : shown.projectId));
  const usedProjectId = usedProject?.id;
  const usedClientId = usedProject?.organizationId ?? clients.find((c) => c.id === (section === "organizations" ? pageId : shown.clientId))?.id;
  useEffect(() => {
    if (usedClientId) remember(recentKey("clients", userId), usedClientId);
    if (usedProjectId) remember(recentKey("projects", userId), usedProjectId);
  }, [userId, usedClientId, usedProjectId]);

  const client = clients.find((c) => c.id === shown.clientId);
  const project = projects.find((p) => p.id === shown.projectId);
  const choose = (scope: Scope) => {
    setOpen(null);
    if (scope.clientId !== shown.clientId || scope.projectId !== shown.projectId || pageAfterPick(pathname, scope)) pick(scope);
  };

  return (
    <div className={`grid grid-cols-2 gap-2 px-4 pb-3 transition-opacity motion-reduce:transition-none lg:grid-cols-1 lg:px-3 ${pending ? "opacity-70" : ""}`} aria-busy={pending} data-tour={PICKERS}>
      <Picker
        kind="Client"
        open={open === "client"}
        setOpen={(on) => setOpen(on ? "client" : null)}
        face={client ? <Tile name={client.name} /> : <IconTile icon={Layers} />}
        name={client?.name ?? "All clients"}
        all={{ label: "All clients", note: plural(projects.length, "project"), icon: Layers }}
        selected={shown.clientId}
        items={clients.map((c) => ({
          id: c.id,
          name: c.name,
          note: plural(c.projects, "project"),
          face: <Tile name={c.name} />,
          badge: c.offTrack ? <HealthBadge health="off_track" count={c.offTrack} /> : null,
        }))}
        recent={recentClients}
        words={{ search: "Search clients", none: "No clients yet.", rest: "Other clients" }}
        onPick={(id) => choose(id ? { clientId: id, projectId: null } : EVERYTHING)}
        footer={{ href: "/organizations", label: "View all clients" }}
      />
      <Picker
        kind="Project"
        open={open === "project"}
        setOpen={(on) => setOpen(on ? "project" : null)}
        face={<IconTile icon={FolderKanban} />}
        name={project?.name ?? "All projects"}
        all={{ label: "All projects", note: client?.name, icon: FolderKanban }}
        selected={shown.projectId}
        items={projects
          .filter((p) => !client || p.organizationId === client.id)
          .map((p) => ({ id: p.id, name: p.name, note: client ? null : p.clientName, face: null, badge: <HealthBadge health={p.health} /> }))}
        recent={recentProjects}
        words={{ search: client ? `Search ${client.name}'s projects` : "Search projects or clients", none: "No running projects.", rest: "Other projects" }}
        onPick={(id) => choose({ clientId: (id && projects.find((p) => p.id === id)?.organizationId) || shown.clientId, projectId: id })}
      />
    </div>
  );
}

type Item = { id: string; name: string; note: string | null; face: ReactNode; badge: ReactNode };

type PickerProps = {
  kind: "Client" | "Project";
  open: boolean;
  setOpen: (open: boolean) => void;
  /** The button: what is picked now. */
  face: ReactNode;
  name: string;
  /** The first row, which takes the pick off again. */
  all: { label: string; note?: string; icon: typeof Layers };
  selected: string | null;
  items: Item[];
  recent: string[];
  words: { search: string; none: string; rest: string };
  onPick: (id: string | null) => void;
  footer?: { href: string; label: string };
};

/** One picker: a button that says what is picked, and a list under it to search and choose from. */
function Picker(props: PickerProps) {
  const { kind, open, setOpen, face, name } = props;
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  });

  return (
    <div
      ref={box}
      className="min-w-0 lg:relative"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
      onBlur={(event) => {
        // Tab went on to something else on the page.
        if (open && event.relatedTarget && !box.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${kind}: ${name}`}
        title={name}
        className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg border bg-surface px-2.5 text-left font-semibold hover:border-brand ${open ? "border-brand" : "border-line"}`}
        onClick={() => setOpen(!open)}
      >
        {face}
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <ChevronsUpDown aria-hidden size={16} className="shrink-0 text-muted" />
      </button>
      {open ? <Choices {...props} refocus={() => button.current?.focus()} /> : null}
    </div>
  );
}

function Choices({ kind, all, selected, items, recent, words, onPick, setOpen, footer, refocus }: PickerProps & { refocus: () => void }) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const searching = typed.trim() !== "";
  const found = searching ? items.filter((item) => matches(typed, item.name, item.note)) : [];
  // Kept as it was when the list opened, so nothing moves under the pointer.
  const [groups] = useState(() => recentFirst(items, recent));
  const lists = searching ? [{ label: null, items: found }] : groups.recent.length ? [{ label: "Recent", items: groups.recent }, { label: words.rest, items: groups.rest }] : [{ label: null, items: groups.rest }];
  const rows: (string | null)[] = [...(searching ? [] : [null]), ...lists.flatMap((list) => list.items.map((item) => item.id))];
  const [active, setActive] = useState(() => Math.max(0, rows.indexOf(selected)));

  useEffect(() => {
    // On a phone the keyboard would cover the list, so it waits until the box is pressed.
    if (!matchMedia("(pointer: coarse)").matches) search.current?.focus();
  }, []);

  const optionId = (row: number) => `${id}-${row}`;
  const choose = (row: string | null) => {
    refocus();
    onPick(row);
  };
  const move = (row: number) => {
    setActive(row);
    document.getElementById(optionId(row))?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || rows.length === 0) return;
    const last = rows.length - 1;
    if (event.key === "ArrowDown") move(active >= last ? 0 : active + 1);
    else if (event.key === "ArrowUp") move(active <= 0 ? last : active - 1);
    else if (event.key === "Enter") choose(rows[active]!);
    else return;
    event.preventDefault();
  };

  const option = (rowId: string | null, inside: ReactNode) => {
    const row = rows.indexOf(rowId);
    const picked = rowId === selected;
    return (
      <div
        key={rowId ?? "all"}
        id={optionId(row)}
        role="option"
        aria-selected={picked}
        className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1 ${row === active ? "bg-brand-soft" : ""}`}
        onPointerMove={() => setActive(row)}
        // Keeps the typing in the search box.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => choose(rowId)}
      >
        {inside}
        {picked ? <Check aria-hidden size={18} className="shrink-0 text-brand" /> : null}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-label={`Choose a ${kind.toLowerCase()}`}
      className={`absolute z-10 mt-1.5 w-[min(23rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface shadow-[0_18px_44px_color-mix(in_srgb,var(--color-ink)_20%,transparent)] lg:left-0 ${kind === "Client" ? "left-4" : "right-4 lg:right-auto"}`}
    >
      <div className="relative border-b border-line p-2">
        <Search aria-hidden size={17} className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-muted" />
        <input
          ref={search}
          type="text"
          role="combobox"
          aria-label={words.search}
          aria-expanded
          aria-controls={`${id}-list`}
          aria-activedescendant={rows.length ? optionId(active) : undefined}
          autoComplete="off"
          enterKeyHint="go"
          className="input pl-9"
          placeholder={words.search}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div id={`${id}-list`} role="listbox" aria-label={kind === "Client" ? "Clients" : "Projects"} className="p-1.5">
        {searching
          ? null
          : option(
              null,
              <>
                <IconTile icon={all.icon} />
                <span className="flex-1 font-semibold">{all.label}</span>
                {all.note ? <span className="truncate text-xs text-muted">{all.note}</span> : null}
              </>,
            )}
        {/* About four rows and the edge of a fifth, which says there is more to scroll to. */}
        <div className={`max-h-[min(14rem,45dvh)] overflow-y-auto overscroll-contain ${searching ? "" : "mt-1.5 border-t border-line pt-1.5"}`}>
          {lists.map((list) =>
            list.items.length ? (
              <div key={list.label ?? "all"} role="group" aria-label={list.label ?? undefined}>
                {list.label ? (
                  <div aria-hidden className="px-2.5 pt-2 pb-1 text-xs text-muted first:pt-1">
                    {list.label}
                  </div>
                ) : null}
                {list.items.map((item) =>
                  option(
                    item.id,
                    <>
                      {item.face}
                      <span className="min-w-0 flex-1">
                        <span className="block leading-5 font-semibold break-words">{item.name}</span>
                        {item.note ? <span className="block truncate text-xs text-muted">{item.note}</span> : null}
                      </span>
                      {item.badge}
                    </>,
                  ),
                )}
              </div>
            ) : null,
          )}
          {searching && found.length === 0 ? <p className="px-2.5 py-3 text-sm text-muted">Nothing matches “{typed.trim()}”.</p> : null}
          {items.length === 0 && !searching ? <p className="px-2.5 py-3 text-sm text-muted">{words.none}</p> : null}
        </div>
      </div>
      {footer ? (
        <Link href={footer.href} className="link flex min-h-11 items-center border-t border-line px-4 text-sm" onClick={() => setOpen(false)}>
          {footer.label}
        </Link>
      ) : null}
    </div>
  );
}
