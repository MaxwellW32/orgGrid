"use client";

import { LoaderCircle, Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { flushSync } from "react-dom";

// Searching without a Search button: the results follow what is typed and chosen, a moment later. The search stays in the
// address, so a result can be opened and come back to, or sent to someone.

const TYPING = 500;
const CHOOSING = 200;
const RESULTS = "people-found";

function useLiveSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const [searching, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  /** Only the last call within the wait searches. */
  const search = useCallback(
    (params: URLSearchParams, wait: number) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => start(() => router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false })), wait);
    },
    [router, pathname],
  );
  return { searching, search };
}

/** The results, quiet while newer ones are on their way. */
function Results({ searching, children }: { searching: boolean; children: ReactNode }) {
  return (
    <div id={RESULTS} aria-busy={searching} className={`min-w-0 scroll-mt-24 transition-opacity motion-reduce:transition-none ${searching ? "opacity-50" : ""}`}>
      {children}
    </div>
  );
}

function SearchIcon({ searching }: { searching: boolean }) {
  const Icon = searching ? LoaderCircle : Search;
  return <Icon aria-hidden size={18} className={`pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted ${searching ? "animate-spin motion-reduce:animate-none" : ""}`} />;
}

/** The filters above a list, searching by themselves. The fields are plain ones with a name; `text` is the box to type in. */
export function LiveFilters({ text, filtered, filters, children }: { text: { value: string; label: string; placeholder: string }; filtered: boolean; filters: ReactNode; children: ReactNode }) {
  const { searching, search } = useLiveSearch();
  const form = useRef<HTMLFormElement>(null);
  const params = () => {
    const all = new URLSearchParams();
    for (const [name, value] of new FormData(form.current!)) if (typeof value === "string" && value.trim()) all.append(name, value.trim());
    return all;
  };
  return (
    <>
      <form
        ref={form}
        role="search"
        className="card card-pad mb-6 grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap"
        onChange={(event) => search(params(), (event.target as HTMLElement).tagName === "INPUT" ? TYPING : CHOOSING)}
        onSubmit={(event) => {
          event.preventDefault();
          search(params(), 0);
        }}
      >
        <label className="col-span-2 sm:min-w-72 sm:flex-1">
          <span className="label">{text.label}</span>
          <span className="relative block">
            <SearchIcon searching={searching} />
            <input className="input pl-10" type="search" name="q" defaultValue={text.value} placeholder={text.placeholder} autoComplete="off" />
          </span>
        </label>
        {filters}
        {filtered ? (
          <button
            type="button"
            className="btn col-span-2"
            onClick={() => {
              for (const field of form.current!.elements) if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = "";
              search(new URLSearchParams(), 0);
            }}
          >
            Clear
          </button>
        ) : null}
      </form>
      <Results searching={searching}>{children}</Results>
    </>
  );
}

type Skill = { id: string; name: string; category: string | null };
export type FindValues = { q: string; skills: string[]; from: string; until: string; free: boolean };

/** Find people: what is needed on the left, who has it on the right, kept in step. */
export function FindPeople({ skills, initial, defaultFrom, projectId, found, children }: { skills: Skill[]; initial: FindValues; defaultFrom: string; projectId?: string; /** How many people are listed. */ found: number; children: ReactNode }) {
  const { searching, search } = useLiveSearch();
  const [values, setValues] = useState(initial);
  const change = (patch: Partial<FindValues>, wait = CHOOSING) => {
    const next = { ...values, ...patch };
    setValues(next);
    const params = new URLSearchParams();
    if (projectId) params.set("project", projectId);
    if (next.q.trim()) params.set("q", next.q.trim());
    for (const id of next.skills) params.append("skill", id);
    if (next.from && next.from !== defaultFrom) params.set("from", next.from);
    if (next.until) params.set("until", next.until);
    if (next.free) params.set("free", "1");
    search(params, wait);
  };
  const chosen = new Set(values.skills);
  const toggle = (id: string) => change({ skills: chosen.has(id) ? values.skills.filter((s) => s !== id) : [...values.skills, id] });
  const categories = [...new Set(skills.map((s) => s.category ?? "Other"))].sort();
  const touched = values.q !== "" || chosen.size > 0 || values.until !== "" || values.free || values.from !== defaultFrom;

  return (
    <div className="grid items-start gap-x-6 lg:grid-cols-[21rem_1fr]">
      <form
        role="search"
        className="card mb-6 lg:sticky lg:top-6 lg:flex lg:max-h-[calc(100vh-3rem)] lg:flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          change({}, 0);
        }}
      >
        <div className="grid gap-4 border-b border-line p-4">
          <label>
            <span className="label">Search</span>
            <span className="relative block">
              <SearchIcon searching={searching} />
              <input className="input pl-10" type="search" value={values.q} onChange={(e) => change({ q: e.target.value }, TYPING)} placeholder="Name, title, skill or place" autoComplete="off" />
            </span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="min-w-0">
              <span className="label">Free from</span>
              <input className="input" type="date" value={values.from} onChange={(e) => change({ from: e.target.value }, TYPING)} />
            </label>
            <label className="min-w-0">
              <span className="label">Until</span>
              <input className="input" type="date" value={values.until} min={values.from} onChange={(e) => change({ until: e.target.value }, TYPING)} />
            </label>
          </div>
          <div className="flex min-h-8 items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 pointer-coarse:min-h-11">
              <input type="checkbox" className="size-5 accent-brand" checked={values.free} onChange={(e) => change({ free: e.target.checked })} />
              Only people who are free
            </label>
            {touched ? (
              <button type="button" className="link text-sm pointer-coarse:min-h-11" onClick={() => change({ q: "", skills: [], from: defaultFrom, until: "", free: false }, 0)}>
                Clear
              </button>
            ) : null}
          </div>
        </div>
        {chosen.size ? (
          <div className="flex flex-wrap gap-2 border-b border-line bg-brand-soft p-4">
            {skills
              .filter((s) => chosen.has(s.id))
              .map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full bg-brand py-1 pr-2 pl-3 text-sm font-semibold text-white hover:bg-brand-strong pointer-coarse:min-h-11"
                  aria-label={`Remove ${s.name}`}
                  onClick={() => toggle(s.id)}
                >
                  {s.name}
                  <X aria-hidden size={15} />
                </button>
              ))}
          </div>
        ) : null}
        <SkillChoices categories={categories} skills={skills} chosen={chosen} toggle={toggle} found={searching ? null : found} />
      </form>
      <Results searching={searching}>{children}</Results>
    </div>
  );
}

/** Folded on a phone, so the people stay in reach; always open beside them on a wide screen. */
function SkillChoices({ categories, skills, chosen, toggle, found }: { categories: string[]; skills: Skill[]; chosen: Set<string>; toggle: (id: string) => void; found: number | null }) {
  const [open, setOpen] = useState(false);
  return (
    <fieldset className="lg:flex lg:min-h-0 lg:flex-col">
      <legend className="sr-only">Skills</legend>
      <button type="button" className="flex min-h-11 w-full items-center justify-between px-4 font-semibold text-brand lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide the skills" : "Choose skills"}
      </button>
      <div className={`p-4 lg:block lg:overflow-y-auto ${open ? "border-t border-line lg:border-t-0" : "hidden"}`}>
        <p className="mb-3 text-sm text-muted">Skills: people need all the ones you choose.</p>
        <div className="space-y-4">
          {categories.map((category) => (
            <div key={category}>
              <div className="mb-1.5 text-sm font-semibold text-muted">{category}</div>
              <div className="flex flex-wrap gap-2">
                {skills
                  .filter((s) => (s.category ?? "Other") === category)
                  .map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={chosen.has(s.id)}
                      className={`rounded-full border px-3 py-1 text-sm pointer-coarse:min-h-11 ${chosen.has(s.id) ? "border-brand bg-brand font-semibold text-white" : "border-line hover:border-brand hover:text-brand"}`}
                      onClick={() => toggle(s.id)}
                    >
                      {s.name}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* On a phone the list is under the skills: this says it changed, and goes there. */}
      {open ? (
        <div className="sticky bottom-0 rounded-b-lg border-t border-line bg-surface p-4 lg:hidden">
          <button
            type="button"
            className="btn btn-primary w-full"
            onClick={() => {
              // Folded at once, so the list is where it will stay when it is scrolled to.
              flushSync(() => setOpen(false));
              document.getElementById(RESULTS)?.scrollIntoView();
            }}
          >
            {found === null ? "Searching…" : found === 0 ? "Nobody matches" : `Show ${found} ${found === 1 ? "person" : "people"}`}
          </button>
        </div>
      ) : null}
    </fieldset>
  );
}
