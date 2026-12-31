/**
 * Demo data: Bluepeak with about 60 people, 12 running projects across 8 client organizations, and the story from
 * the intake call (Telmid, Tommy, John Brown). Every account is an @planhr.test address, so nobody gets email.
 *
 *   npm run db:seed            (refuses when the database has any real person in it)
 *
 * It replaces everything in the app's tables. Dates are relative to today, so the demo is always fresh.
 */
import "./load-env";
import { sql } from "drizzle-orm";
import { db } from "../db";
import {
  assignments,
  auditLog,
  comments,
  deliverables,
  organizations,
  projects,
  sessions,
  skills,
  sowDocuments,
  staffingRequests,
  tasks,
  userSkills,
  users,
} from "../db/schema";
import type { Role, SkillLevel, TaskStatus } from "../lib/constants";
import { addDays, today, weekStart } from "../lib/dates";
import { TEST_EMAIL_DOMAIN, TEST_PERSONAS } from "../lib/test-mode";
import { telmidSow } from "./sample-sow";

// A fixed sequence, so every seed is the same demo.
let state = 20261221;
const rand = () => ((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T>(items: readonly T[]) => items[Math.floor(rand() * items.length)]!;
const chance = (p: number) => rand() < p;

const SKILLS = [
  ["Python", "Languages"], ["Flask", "Frameworks"], ["Django", "Frameworks"], ["JavaScript", "Languages"], ["TypeScript", "Languages"],
  ["React", "Frameworks"], ["Next.js", "Frameworks"], ["Node.js", "Frameworks"], ["Java", "Languages"], ["Spring", "Frameworks"],
  ["C#", "Languages"], [".NET", "Frameworks"], ["SQL", "Data"], ["PostgreSQL", "Data"], ["Data engineering", "Data"],
  ["Power BI", "Data"], ["AWS", "Cloud"], ["Azure", "Cloud"], ["Docker", "Cloud"], ["Kubernetes", "Cloud"], ["Terraform", "Cloud"],
  ["UX design", "Design"], ["Figma", "Design"], ["QA automation", "Quality"], ["Selenium", "Quality"], ["iOS", "Mobile"],
  ["Android", "Mobile"], ["Flutter", "Mobile"], ["Project management", "Delivery"], ["Scrum", "Delivery"],
] as const;

const PROFILES: Record<string, string[]> = {
  "Backend engineer": ["Python", "Flask", "Django", "SQL", "PostgreSQL", "Docker", "AWS"],
  "Frontend engineer": ["JavaScript", "TypeScript", "React", "Next.js", "Figma"],
  "Full-stack engineer": ["TypeScript", "React", "Node.js", "PostgreSQL", "Docker"],
  "Java engineer": ["Java", "Spring", "SQL", "Kubernetes", "AWS"],
  ".NET engineer": ["C#", ".NET", "SQL", "Azure"],
  "Data engineer": ["Python", "SQL", "Data engineering", "Power BI", "AWS"],
  "DevOps engineer": ["Docker", "Kubernetes", "Terraform", "AWS", "Azure"],
  "QA engineer": ["QA automation", "Selenium", "JavaScript", "Python"],
  "Mobile engineer": ["iOS", "Android", "Flutter", "TypeScript"],
  "UX designer": ["UX design", "Figma"],
};

const FIRST = ["Andre", "Shanice", "Damion", "Kerry-Ann", "Javier", "Nadine", "Omar", "Tanya", "Ricardo", "Simone", "Dwayne", "Kimberly", "Marlon", "Alicia", "Jermaine", "Monique", "Andrew", "Tamara", "Kevin", "Natalie", "Brian", "Stacy-Ann", "Garfield", "Renee", "Patrick", "Camille", "Rohan", "Danielle", "Gregory", "Keisha", "Delroy", "Melissa", "Clive", "Sasha", "Neville", "Abigail", "Fabian", "Chantal", "Orville", "Latoya", "Wayne", "Petra", "Desmond", "Shauna", "Horace", "Kadian", "Leon", "Annette", "Mark", "Trudy"];
const LAST = ["Campbell", "Williams", "Thompson", "Morgan", "Henry", "Edwards", "Francis", "Walker", "Wright", "Gordon", "Robinson", "Taylor", "Johnson", "Hamilton", "Palmer", "Mitchell", "Allen", "Barrett", "Ellis", "Spence", "McKenzie", "Gayle", "Daley", "Powell", "Facey"];
const LOCATIONS = ["Kingston", "Kingston", "Kingston", "Montego Bay", "Remote"];

type Person = { id: string; name: string; email: string; role: Role; title: string; department: string; location: string; skills: [string, SkillLevel][] };

function email(name: string) {
  return `${name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}${TEST_EMAIL_DOMAIN}`;
}

async function main() {
  const real = await db.execute<{ n: number }>(sql`select count(*)::int as n from users where email not like '%.test'`);
  if (Number(real.rows[0]?.n ?? 0) > 0 && !process.argv.includes("--force")) {
    console.error("This database has real people in it. The seed replaces everything, so it stops here.");
    process.exit(1);
  }

  const now = new Date();
  const day = today(now);
  const monday = weekStart(day);
  const at = (d: string, hour = 15) => new Date(`${d}T${String(hour).padStart(2, "0")}:00:00-05:00`);

  await db.transaction(async (tx) => {
    for (const table of [auditLog, comments, tasks, deliverables, staffingRequests, assignments, sessions, projects, organizations, userSkills, skills]) {
      await tx.delete(table);
    }
    await tx.delete(users);

    const skillIds = new Map<string, string>();
    for (const [name, category] of SKILLS) {
      const [row] = await tx.insert(skills).values({ name, category }).returning({ id: skills.id });
      skillIds.set(name, row.id);
    }

    const people: Person[] = [];
    const add = (p: Omit<Person, "id" | "email"> & { email?: string }) => {
      const person = { ...p, id: crypto.randomUUID(), email: p.email ?? email(p.name) };
      people.push(person);
      return person;
    };
    const levelFor = (): SkillLevel => pick(["beginner", "intermediate", "intermediate", "expert", "expert"] as const);
    const skillsFor = (title: string) => {
      const all = PROFILES[title] ?? [];
      return all.filter((_, i) => i < 2 || chance(0.6)).map((s): [string, SkillLevel] => [s, levelFor()]);
    };

    const lorna = add({ name: TEST_PERSONAS.admin.name, email: TEST_PERSONAS.admin.email, role: "admin", title: "Operations administrator", department: "Operations", location: "Kingston", skills: [] });
    const hannah = add({ name: TEST_PERSONAS.hr.name, email: TEST_PERSONAS.hr.email, role: "hr", title: "HR business partner", department: "People", location: "Kingston", skills: [] });
    add({ name: "Dorothy Shaw", role: "admin", title: "Head of resourcing", department: "Operations", location: "Kingston", skills: [["Project management", "expert"]] });
    const mgr = (name: string, mail?: string) =>
      add({ name, email: mail, role: "manager", title: "Engagement manager", department: "Delivery", location: pick(LOCATIONS), skills: [["Project management", "expert"], ["Scrum", levelFor()]] });
    const tommy = mgr(TEST_PERSONAS.manager.name, TEST_PERSONAS.manager.email);
    const grace = mgr(TEST_PERSONAS.manager2.name, TEST_PERSONAS.manager2.email);
    const managers = [tommy, grace, mgr("Marcia Wong"), mgr("Devon Lindo"), mgr("Paula Chin"), mgr("Craig Simpson"), mgr("Yanique Brooks"), mgr("Owen Malcolm")];

    const john = add({ name: TEST_PERSONAS.staff.name, email: TEST_PERSONAS.staff.email, role: "staff", title: "Backend engineer", department: "Engineering", location: "Kingston", skills: [["Python", "expert"], ["Flask", "expert"], ["SQL", "intermediate"], ["PostgreSQL", "intermediate"]] });
    const kemar = add({ name: TEST_PERSONAS.booked.name, email: TEST_PERSONAS.booked.email, role: "staff", title: "Backend engineer", department: "Engineering", location: "Kingston", skills: [["Python", "expert"], ["Flask", "intermediate"], ["Docker", "intermediate"]] });
    const titles = Object.keys(PROFILES);
    const used = new Set(people.map((p) => p.name));
    while (people.length < 60) {
      const name = `${pick(FIRST)} ${pick(LAST)}`;
      if (used.has(name)) continue;
      used.add(name);
      const title = pick(titles);
      add({ name, role: "staff", title, department: title.includes("designer") ? "Design" : "Engineering", location: pick(LOCATIONS), skills: skillsFor(title) });
    }
    // A couple more Python + Flask people, one free and one booked, so the search shows both kinds.
    const pythonistas = people.filter((p) => p.role === "staff" && p.title === "Backend engineer" && p !== john && p !== kemar).slice(0, 2);
    for (const p of pythonistas) if (!p.skills.some(([s]) => s === "Flask")) p.skills.push(["Flask", "intermediate"]);

    for (const p of people) {
      const reportsToId = p.role === "staff" ? pick(managers).id : p.role === "manager" ? lorna.id : null;
      await tx.insert(users).values({ id: p.id, name: p.name, email: p.email, role: p.role, title: p.title, department: p.department, location: p.location, reportsToId, emailVerified: true, joinedAt: new Date() });
      for (const [skill, level] of p.skills) await tx.insert(userSkills).values({ userId: p.id, skillId: skillIds.get(skill)!, level }).onConflictDoNothing();
    }

    const orgs = [
      ["Telmid", "Telecoms", "Marcus Hall"],
      ["Northshore Bank", "Banking", "Elaine Shaw"],
      ["Island Fresh Grocers", "Grocery", "Peter Lyn"],
      ["PayLink", "Fintech", "Sandra Ruiz"],
      ["Coral Insurance", "Insurance", "Michael Grey"],
      ["Harbour Logistics", "Logistics", "Joan Pryce"],
      ["Bluewater Health", "Healthcare", "Dr. Ian Moss"],
      ["Summit Energy", "Energy", "Keith Allen"],
    ] as const;
    const orgIds = new Map<string, string>();
    for (const [name, industry, contactName] of orgs) {
      const [row] = await tx
        .insert(organizations)
        .values({ name, industry, contactName, contactEmail: `${contactName.toLowerCase().replace(/[^a-z]+/g, ".")}@client.example`, createdById: hannah.id, createdAt: at(addDays(day, -200)) })
        .returning({ id: organizations.id });
      orgIds.set(name, row.id);
    }

    // [org, project, manager, start (weeks from this Monday), end (weeks), team size]
    const plan: [string, string, (typeof managers)[number], number, number | null, number][] = [
      ["Telmid", "Customer portal rebuild", tommy, 0, 20, 0],
      ["Telmid", "Billing data platform", managers[2], -10, 8, 4],
      ["Northshore Bank", "Loan origination system", grace, -14, 10, 5],
      ["PayLink", "Merchant onboarding app", grace, -6, 14, 4],
      ["Island Fresh Grocers", "Online ordering", managers[3], -12, 2, 4],
      ["Island Fresh Grocers", "Stock forecasting", managers[4], -8, 12, 3],
      ["Coral Insurance", "Claims self-service", managers[5], -16, 6, 5],
      ["Harbour Logistics", "Shipment tracking", managers[6], -5, 15, 4],
      ["Bluewater Health", "Patient booking", managers[7], -9, 9, 4],
      ["Summit Energy", "Meter analytics dashboard", managers[4], -4, 16, 3],
      ["Northshore Bank", "Mobile banking refresh", managers[3], -2, 20, 4],
      ["PayLink", "Fraud rules engine", managers[2], -11, 1, 3],
    ];

    const free = new Set([john.id]);
    // About eight people stay on the bench (John among them), so HR and the plan have someone to place.
    const bench = people.filter((p) => p.role === "staff" && p !== john && p !== kemar).slice(-7);
    for (const b of bench) free.add(b.id);
    const pool = people.filter((p) => p.role === "staff" && !free.has(p.id) && p !== kemar);
    let cursor = 0;

    const taskNames = [
      ["Back end", "Front end", "Tests"],
      ["API design", "Data model", "Integration"],
      ["Wireframes", "Build", "QA sign-off"],
      ["Spike", "Implementation", "Documentation"],
    ];
    const about: Record<string, string> = {
      "Back end": "Build the server side: save and load the data, check who may see it, and return clear errors. Done when the front end can use every part of it.",
      "Front end": "Build the screens from the approved designs and connect them to the back end. Done when it works on a phone and on a computer.",
      Tests: "Test the main paths and what happens when something goes wrong. Done when every test passes and the bugs found are fixed.",
      "API design": "Agree what each request takes and returns, and write it down with examples. Done when the front end and back end both sign it off.",
      "Data model": "Decide which records we keep and how they connect, then set up the tables. Done when the client's sample data loads without errors.",
      Integration: "Connect our side to the client's system and handle it being slow or offline. Done when real test data goes both ways.",
      Wireframes: "Sketch each screen and how people move between them, then go through them with the client. Done when the client approves them.",
      Build: "Build the approved screens and what sits behind them. Done when everything in the wireframes works on the test site.",
      "QA sign-off": "Go through the client's checklist on the test site and log what fails. Done when nothing serious is open and the client signs off.",
      Spike: "Try the two likely ways of doing this in a small test and compare them. Done when we have picked one and written down why.",
      Implementation: "Build it the way the spike recommended, behind the client's sign-in. Done when it is on the test site and reviewed.",
      Documentation: "Write a short guide for the client's staff, with screenshots. Done when someone new can follow it without help.",
      "First version": "A simple version that works from start to finish, ready for someone else to look at.",
      "Review and fixes": "Have a teammate go through it, then fix what they find.",
    };
    const deliverableNames = ["Authentication and user accounts", "Data migration", "Reporting dashboard", "Payments integration", "Admin console", "Notifications", "Performance and security review", "User acceptance testing", "Go-live and handover"];

    for (const [orgName, name, manager, startWeek, endWeek, size] of plan) {
      const startDate = addDays(monday, startWeek * 7);
      const endDate = endWeek === null ? null : addDays(monday, endWeek * 7 - 3);
      const [project] = await tx
        .insert(projects)
        .values({
          organizationId: orgIds.get(orgName)!,
          name,
          description: `${name} for ${orgName}, as set out in the statement of work.`,
          managerId: manager.id,
          status: "active",
          startDate,
          endDate,
          createdById: hannah.id,
          createdAt: at(addDays(startDate, -7)),
        })
        .returning({ id: projects.id });
      await tx.insert(auditLog).values({ actorId: hannah.id, entityType: "project", entityId: project.id, projectId: project.id, action: "created", summary: `Created project ${name} for ${orgName}`, at: at(addDays(startDate, -7)) });

      const team: Person[] = [];
      if (name === "Loan origination system") team.push(kemar);
      while (team.length < size && cursor < pool.length) team.push(pool[cursor++]!);
      for (const member of team) {
        // A few bookings end in the next fortnight, so HR's "ending soon" list has something in it.
        const ends = chance(0.15) ? addDays(day, 3 + Math.floor(rand() * 10)) : null;
        await tx.insert(assignments).values({ projectId: project.id, userId: member.id, startDate, endDate: ends, createdById: hannah.id, createdAt: at(addDays(startDate, -3)) });
        await tx.insert(auditLog).values({ actorId: hannah.id, entityType: "assignment", entityId: project.id, projectId: project.id, action: "booked", summary: `Booked ${member.name} on ${name}`, at: at(addDays(startDate, -3)) });
      }
      if (team.length === 0) {
        // Telmid's new project: only its statement of work, for Tommy to break down.
        const text = telmidSow(startDate, endDate!);
        const data = Buffer.from(text, "utf8");
        await tx.insert(sowDocuments).values({ projectId: project.id, fileName: "Telmid - Customer portal rebuild - SOW.txt", mimeType: "text/plain; charset=utf-8", size: data.length, data, text, uploadedById: hannah.id, createdAt: at(addDays(startDate, -7)) });
        continue;
      }

      const count = 4 + Math.floor(rand() * 3);
      for (let d = 0; d < count; d++) {
        const due = addDays(startDate, Math.round(((d + 1) / count) * ((endDate ? (Date.parse(endDate) - Date.parse(startDate)) / 864e5 : 120) - 7)));
        const owner = team[d % team.length]!;
        const [deliverable] = await tx
          .insert(deliverables)
          .values({ projectId: project.id, title: deliverableNames[(d + name.length) % deliverableNames.length]!, ownerId: owner.id, dueDate: due, position: d, createdById: manager.id, createdAt: at(startDate) })
          .returning({ id: deliverables.id });
        let allDone = true;
        let lastClose: Date | null = null;
        for (const [i, part] of pick(taskNames).entries()) {
          const taskDue = addDays(due, -7 + i * 3);
          const assignee = i === 0 ? owner : pick(team);
          let status: TaskStatus = "todo";
          let closedAt: Date | null = null;
          if (taskDue < day) {
            status = chance(0.85) ? "done" : pick(["in_progress", "blocked"] as const);
            if (status === "done") closedAt = at(addDays(taskDue, chance(0.75) ? -Math.floor(rand() * 3) : 1 + Math.floor(rand() * 5)), 14);
            if (closedAt && closedAt > now) closedAt = at(addDays(day, -1), 14);
          } else if (taskDue < addDays(day, 10)) {
            status = pick(["todo", "in_progress", "in_progress"] as const);
          }
          if (status !== "done") allDone = false;
          if (closedAt && (!lastClose || closedAt > lastClose)) lastClose = closedAt;
          const [task] = await tx
            .insert(tasks)
            .values({
              projectId: project.id,
              deliverableId: deliverable.id,
              title: part,
              description: about[part],
              assigneeId: assignee.id,
              dueDate: taskDue,
              status,
              blockedReason: status === "blocked" ? "Waiting on the client's test environment" : null,
              startedAt: status === "todo" ? null : at(addDays(taskDue, -6)),
              closedAt,
              dueAtClose: closedAt ? taskDue : null,
              position: i,
              createdById: manager.id,
              createdAt: at(startDate),
            })
            .returning({ id: tasks.id });
          // Every deliverable's first task is split up, so the demo shows subtasks in each state.
          for (const [n, piece] of (i === 0 ? ["First version", "Review and fixes"] : []).entries()) {
            const pieceDue = addDays(taskDue, n - 1);
            const pieceStatus: TaskStatus = closedAt || (n === 0 && status === "in_progress") ? "done" : n === 0 ? status : "todo";
            // Finished by its own due date, and never after the task it is part of.
            const finished = closedAt ?? at(addDays(pieceDue < day ? pieceDue : day, -1), 14);
            await tx.insert(tasks).values({
              projectId: project.id,
              deliverableId: deliverable.id,
              parentTaskId: task.id,
              title: piece,
              description: about[piece],
              assigneeId: n === 0 ? assignee.id : team[(d + 1) % team.length]!.id,
              dueDate: pieceDue,
              status: pieceStatus,
              blockedReason: pieceStatus === "blocked" ? "Waiting on the client's test environment" : null,
              startedAt: pieceStatus === "todo" ? null : at(addDays(taskDue, -6)),
              closedAt: pieceStatus === "done" ? finished : null,
              dueAtClose: pieceStatus === "done" ? pieceDue : null,
              position: n,
              createdById: manager.id,
              createdAt: at(startDate),
            });
          }
          if (closedAt) {
            await tx.insert(auditLog).values({ actorId: assignee.id, entityType: "task", entityId: task.id, projectId: project.id, action: "status", summary: `Moved "${part}" from In progress to Done`, at: closedAt, before: { status: "in_progress" }, after: { status: "done" } });
          }
        }
        if (allDone && lastClose) {
          await tx.update(deliverables).set({ state: "done", doneAt: lastClose, doneById: manager.id, dueAtClose: due }).where(sql`${deliverables.id} = ${deliverable.id}`);
        }
      }
    }

    // Two requests waiting for HR, from managers who still need people.
    const waiting = bench.slice(0, 2);
    const [hall] = await tx.select({ id: projects.id }).from(projects).where(sql`${projects.name} = 'Shipment tracking'`);
    const [mobile] = await tx.select({ id: projects.id }).from(projects).where(sql`${projects.name} = 'Mobile banking refresh'`);
    for (const [i, person] of waiting.entries()) {
      const projectId = i === 0 ? hall!.id : mobile!.id;
      const requestedById = i === 0 ? managers[6].id : managers[3].id;
      await tx.insert(staffingRequests).values({ projectId, userId: person.id, requestedById, startDate: addDays(monday, 7), endDate: null, note: "The client added scope; we need one more pair of hands.", createdAt: at(addDays(day, -1)) });
    }
  });

  const counts = await db.execute<{ people: number; projects: number; tasks: number }>(
    sql`select (select count(*)::int from users) as people, (select count(*)::int from projects) as projects, (select count(*)::int from tasks) as tasks`,
  );
  console.log(`Seeded Bluepeak: ${counts.rows[0]?.people} people, ${counts.rows[0]?.projects} projects, ${counts.rows[0]?.tasks} tasks.`);
  console.log("Personas (dev only): /api/test-login?as=<admin|hr|manager|manager2|staff|booked>&secret=<TEST_MODE_SECRET>");
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
