import { describe, expect, it } from "vitest";
import { nameFromEmail, readPeopleList } from "@/lib/people-list";

const short = (text: string) => readPeopleList(text).people.map((p) => [p.name, p.email, p.role, p.title]);

describe("a pasted list of people", () => {
  it("reads name, email and role in any order", () => {
    expect(short("Jane Doe, jane@x.com, manager\nhr; Sam Lee; SAM@x.com")).toEqual([
      ["Jane Doe", "jane@x.com", "manager", null],
      ["Sam Lee", "sam@x.com", "hr", null],
    ]);
  });
  it("reads columns copied from a spreadsheet and skips the heading row", () => {
    expect(short("Name\tEmail\tJob\tRole\nJane Doe\tjane@x.com\tQA, senior\tStaff\n\nFirst\tLast\tE-mail\nSam\tLee\tsam@x.com")).toEqual([
      ["Jane Doe", "jane@x.com", "staff", "QA, senior"],
      ["Sam Lee", "sam@x.com", "staff", null],
    ]);
  });
  it("reads an address book's list on one line", () => {
    expect(short("Jane Doe <jane@x.com>, Sam Lee <sam@x.com>; kim.poe@x.com")).toEqual([
      ["Jane Doe", "jane@x.com", "staff", null],
      ["Sam Lee", "sam@x.com", "staff", null],
      ["Kim Poe", "kim.poe@x.com", "staff", null],
    ]);
  });
  it("keeps a comma inside quotes, and a job title that only contains a role's word", () => {
    expect(short('"Doe, Jane",jane@x.com,Project manager')).toEqual([["Doe, Jane", "jane@x.com", "staff", "Project manager"]]);
  });
  it("gives people without a role the chosen one", () => {
    expect(readPeopleList("a@x.com\nb@x.com, admin", "manager").people.map((p) => p.role)).toEqual(["manager", "admin"]);
  });
  it("says what it could not read, once each", () => {
    const { people, problems } = readPeopleList("no email here\njane@x\njane@x.com\nJANE@x.com\na..b@x.com");
    expect(people).toHaveLength(1);
    expect(problems.map((p) => p.why)).toEqual(["There is no email address.", "That email address doesn't look right.", "It is in the list twice.", "That email address doesn't look right."]);
  });
  it("makes a name from an email", () => {
    expect(nameFromEmail("jane.doe22+work@x.com")).toBe("Jane Doe");
    expect(nameFromEmail("007@x.com")).toBe("007@x.com");
  });
});
