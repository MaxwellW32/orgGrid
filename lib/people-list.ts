import { ROLE_LABEL, ROLES, type Role } from "@/lib/constants";

// A pasted list of people, read the way it was written: "Name, email, role" lines, columns copied from a spreadsheet,
// "Name <email>" from an address book, or only emails. Pure, so the pop-up shows exactly what the server will add.

export type ListedPerson = { name: string; email: string; role: Role; title: string | null };
export type PeopleList = { people: ListedPerson[]; /** Lines nobody could be read from, and why. */ problems: { text: string; why: string }[] };

export const PEOPLE_LIST_MAX = 200;

const EMAIL = /[a-z0-9][a-z0-9._%+'-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const ROLE_WORDS = new Map<string, Role>([...ROLES.flatMap((r): [string, Role][] => [[r, r], [ROLE_LABEL[r].toLowerCase(), r]]), ["administrator", "admin"], ["employee", "staff"]]);

/** Splits on commas, semicolons or tabs, except inside quotes. A spreadsheet's tabs win: a cell may hold a comma. */
function cells(line: string): string[] {
  const separator = line.includes("\t") ? /\t/ : /[,;]/;
  const out = [""];
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && separator.test(ch)) out.push("");
    else out[out.length - 1] += ch;
  }
  return out.map((c) => c.replace(/[<>()[\]]/g, " ").replace(/\s+/g, " ").replace(/^[\s:–-]+|[\s:–-]+$/g, "")).filter(Boolean);
}

/** "jane.doe@x.com" is most likely Jane Doe. */
export function nameFromEmail(email: string): string {
  const words = email.split("@")[0].split("+")[0].replace(/\d+/g, "").split(/[._-]+/).filter(Boolean);
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") || email;
}

export function readPeopleList(text: string, defaultRole: Role = "staff"): PeopleList {
  const people: ListedPerson[] = [];
  const problems: PeopleList["problems"] = [];
  const seen = new Set<string>();
  const add = (email: string, words: string[]) => {
    const address = email.toLowerCase();
    if (address.includes("..") || /[.'-]@/.test(address)) return problems.push({ text: email, why: "That email address doesn't look right." });
    if (seen.has(address)) return problems.push({ text: email, why: "It is in the list twice." });
    seen.add(address);
    const roleAt = words.findIndex((w) => ROLE_WORDS.has(w.toLowerCase()));
    const role = roleAt < 0 ? defaultRole : ROLE_WORDS.get(words[roleAt].toLowerCase())!;
    const [first, second] = words.filter((_, i) => i !== roleAt);
    // First and last name in columns of their own; anything else after the name is a job title.
    const split = first && second && !first.includes(" ") && !second.includes(" ");
    people.push({ name: (split ? `${first} ${second}` : first || nameFromEmail(address)).slice(0, 120), email: address, role, title: split ? null : (second?.slice(0, 120) ?? null) });
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const found = [...line.matchAll(EMAIL)];
    if (found.length === 0) {
      // The heading row of a spreadsheet isn't a person who went wrong.
      if (cells(line).some((c) => /^e-?mail( address)?$/i.test(c))) continue;
      problems.push({ text: line, why: line.includes("@") ? "That email address doesn't look right." : "There is no email address." });
    } else if (found.length === 1) {
      add(found[0][0], cells(line.replace(found[0][0], " ")));
    } else {
      // Several on one line, as an address book gives them: each name stands before its email.
      let from = 0;
      for (const match of found) {
        add(match[0], cells(line.slice(from, match.index)));
        from = match.index + match[0].length;
      }
    }
  }
  return { people, problems };
}
