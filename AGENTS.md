# PlanHR

Bluepeak's staffing and delivery app (the Intellibus capstone): who works here and what they can do, who is on which
client project and until when, and whether each project's SOW is being delivered on time. Built on the structure of
Trackwise, its reference project.

## What it does

- **People and skills**: everyone with a title, department, reporting line and skills at a level (Beginner,
  Intermediate, Expert). An admin adds people (Admin, or `npm run user:add`); only people added may sign in
  (Google or an email link), plus `ADMIN_EMAILS`, who become admins on first sign-in.
- **Invites**: adding someone emails them a button to the sign-in page (`lib/invite.ts`; nothing secret in it, nothing that
  runs out). Admin adds one person or a pasted list (`lib/people-list.ts`, pure, unit-tested) and shows who is joined,
  invited or neither. An added person's email counts as verified, or Better Auth refuses Google until they have used an email
  link once. A new email address signs the person out and unlinks the old Google account. Test accounts on a built
  server never send email: anyone can be staging's test admin.
- **Organizations → projects → deliverables → tasks → subtasks**: HR or an admin adds a client and its projects, names one
  manager and uploads the SOW (kept in Postgres, `sow_documents`). The manager breaks the SOW into deliverables, each
  into tasks with assignees and due dates; a deliverable is ticked delivered once its tasks are done. A big task can be
  split into subtasks (`tasks.parent_task_id`, one level): tasks in every way, with their own person, date, comments
  and place in the plan and track record. A task can't be done while a subtask is open, progress counts main tasks
  only, and the person doing a task can add subtasks for themselves (planners, for anyone on the project).
- **Client and project pickers** (top left; `components/scope-picker.tsx`, `lib/scope.ts`): what is picked decides what Home, My tasks,
  Weekly schedule, Requests, Projects and Reports show; the pages under "All of Bluepeak" never change. Searchable, recently used first
  (this browser only). Kept in a cookie with the person's id in it; a page reads it with `getScope(viewer)` (`lib/dal/scope.ts`)
  and narrows with `inScope` or, in a query, `scopeWhere`. A new page about projects should follow it too. HR and admins pick from every client, managers
  from their own, staff have no pickers (`canPickScope`). "Clients" is in everyone's menu.
- **Clients** (`/organizations`) lists every client with its running projects in a drop-down and their managers, searched by client name only.
  A client's page opens with its **organization chart** (`components/org-chart.tsx`, `lib/client-chart.ts`): the client, each project's
  manager, then the team. The page has a preview; a button opens the whole chart with zoom. The pictures are drawn stand-ins (`public/avatars`,
  `dummyPicture`) until people have their own. Who reports to whom inside Bluepeak is `/org-chart` ("Reporting lines", from People).
  **Projects** (`/projects`) is
  the table of the picked client's projects, or all of them, with manager, client, status and deliverables done, sorted by `?sort=` and `?dir=` (`lib/project-sort.ts`).
- **Planning with AI** (`/projects/[id]/setup`): statement of work → deliverables → team → tasks, one step at a time, for
  whoever may plan the project. AI only suggests; a person edits, adds or skips each one, and what is left waits in
  `ai_drafts` for next time. A project starts at `/organizations/[id]/new-project`: a file or pasted text
  (`sow_documents.text`), from which AI fills in the details and suggests a manager. On their own task, staff can have it split
  into subtasks. Every step works by hand too.
- **Capacity is counted in projects, never hours** (`lib/capacity.ts`): staff are on one project at a time,
  managers lead at most two at once, HR and admins are not booked. Hard limits, checked inside the booking's
  transaction behind an advisory lock per person (`lib/dal/bookings.ts`).
- **Staffing**: a manager searches by typing, skills and availability (Find people; the list follows without a Search button:
  `components/live-search.tsx`, also on People), requests a person for their project;
  HR approves (which books them, and declines that person's other requests that no longer fit) or declines. HR
  can also book directly and change or end a booking.
- **Weekly schedule** (`/plan`): one week at a time with arrows to the others (`?week=`), and the full schedule (`?view=full`) with six
  side by side: Free, On track, At risk, Overdue (always with a text label), filtered by manager and skill.
  A manager's Home shows their own team's week; HR and admins get how every client is doing, the staffing requests and what is due next. A number or status on top opens the people behind it. **Reports**: every client's projects with a
  verdict (Off track, Needs attention, On track, Not started) and what each one needs doing, worst first, under two charts
  (`components/report-charts.tsx`: a block per project by client, and tasks finished each week, on time and late); and each person's
  track record (on time, late, average days late, CSV). Staff see their own record only. The verdict and the to-dos come
  from `lib/health.ts` (pure, unit-tested); a project's page opens with the same.
- **History**: every change is in `audit_log` (append-only), with the reason a due date moved (required once a
  date is set: `actions/delivery.ts` `dueChangeReason`). Closing writes the closure snapshot (`closed_at`,
  `due_at_close`) so on-time never changes afterwards.

Roles (`lib/permissions.ts`, pure and unit-tested): **admin** (everything, users, skills catalogue, audit),
**hr** (clients, projects, SOWs, staffing), **manager** (their own projects: plan, request people), **staff** (their
projects and tasks, their own skills and record).

- **Lists that only grow** (a client's projects, decided requests) show a few and fold or link the rest: `cutOff` (`lib/lists.ts`) with `More` (`components/ui.tsx`).
  Finished projects are folded under the running ones. The pickers hold names and counts only, never how a project is going.

## The look

- Bluepeak's brand guidelines are in `app/globals.css` and only there: colours, fonts and text sizes. Tailwind's own
  colours, sizes and weights are switched off, so `bg-red-500`, `text-lg` or `font-bold` do nothing; add a name there
  if one is missing. Emails can't read it (`lib/mail/templates.ts` repeats the values).
- Build screens from `components/ui.tsx` (`PageHeader` with crumbs, `Section`, `Facts`, `StatList`, `FilterBar`,
  `Views`, `LinkIf`), `components/dialog.tsx` (every add and edit form opens in one) and `components/action-form.tsx`
  (`Field`, `FormButtons`). A wide table gets `table-stack` and `data-label` on its cells, which makes it cards on a phone.
- Work is listed one way everywhere (`components/task-list.tsx` `TaskTree`): what it is, then person, due and status in the same
  columns, with lines joining a subtask to its task. A project's deliverables are one continuous list on top of it
  (`components/deliverable-list.tsx`): names in bold, delivered ones folded, a task's status changed right in the row.
- A status is changed by pressing it (`components/status-menu.tsx`): one small menu everywhere, saved at once. Whoever may not
  change it gets the plain `TaskStatusBadge`. Every task has a description, asked for when it is added and shown wherever tasks
  are listed (`components/description-field.tsx`, which can have AI write it); a subtask may leave it out.
- On screen a client is a "client", never an "organization". Link to a project or task only where the viewer may open it:
  `openableProjects(viewer)` with `LinkIf`.
- **Getting back**: `PageHeader` puts an arrow at the top that goes to wherever the person came from (`lib/back.ts`,
  `components/back-button.tsx`, from the tab's own history), or `up`/the last crumb when there is nowhere to go back to. A page opened from the
  menu has none (`MenuLink`). A new page needs its name in `lib/back.ts`. Links open things; only the pickers set what is picked.
- The walkthrough is `lib/tour.ts` (the words, one step per menu item) and `components/tour.tsx`, at the top right of Home.
  It opens by itself only when signing in lands on Home, once per sign-in (`signInKey`, localStorage), until the person
  finishes it. `scripts/test-browser.mjs` turns it off unless `--tour` is given.

## The name

The app is **PlanHR** (`APP_NAME`, `lib/constants.ts`): on screen, in the code, in every database and on the server.
**orgGrid** is the team that builds it, not the app. **Bluepeak** is the company using it. The app carried the team's name
at first; `npm run dev` still moves a practice database from then to the new name.

## Conventions (as in Trackwise)

- Next.js 16.4.1 (`cacheComponents` off), React 19, Better Auth, Drizzle on Postgres, Tailwind 4, zod 4.
- Data access in `lib/dal/*` takes the viewer; permissions are pure predicates; mutations are server actions in
  `actions/`: zod parse → `requireViewer`/`requireAllowed` → permission → transaction → `record()` in the audit log →
  `ActionResult` (`lib/forms.ts` `formAction`). Forms use `components/action-form.tsx`, which submits by hand so
  React 19 does not clear the fields after each save.
- Days are `YYYY-MM-DD` strings in Bluepeak's time zone (America/Jamaica, `lib/dates.ts`).
- Schema in `db/schema.ts`, no migrations folder. Locally `npm run dev` applies additions by itself
  (an embedded Postgres on 5546; `npm run db:local` runs it alone). `npm run db:push` also applies removals and renames;
  `npm run db:seed` empties it and fills it with Bluepeak demo data (refuses when a real person exists).
  On the server, deploys apply the schema themselves (docs/DEPLOY.md): **additions go in by themselves, removals go
  after the switch by themselves, a rename stops the deploy** for a person to plan.
- Checks before calling anything done: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run build`, and
  a look at the changed screen in the real app.

## AI

- Two ways, chosen in `lib/ai/engine.ts`: `LOCAL_CLAUDE=on` asks the Claude command line on this computer with its owner's
  own plan (development only, for that person's own testing), `ANTHROPIC_API_KEY` asks the API (what a server uses). Same
  prompts, same schema, same check of the answer (`lib/ai/ask.ts`). Neither: the AI buttons don't show.
- The questions and the shapes of the answers are in `lib/ai/plan.ts` (pure, unit-tested); `lib/ai/jobs.ts` checks who asks and
  gathers the facts. People go out as codes (P1) and dates are checked against the project, so an answer can't name
  someone who wasn't offered. Never let AI write to the plan: `actions/planning.ts` adds what a person accepted.
- Asked through `POST /api/ai`, not a server action: those run one at a time and would hold up every save.

## Trying it locally

`npm run dev` (port 3020) does all of it (`scripts/dev.mjs`): makes `.env.local` when there is none, starts the
**practice database** on this computer (`scripts/local-db.mjs`), adds what this branch's tables need, fills it with
made-up people when it is empty, and starts the app. Three databases, never shared: one per laptop, staging's and
production's. `npm run dev -- --fresh` empties the practice database and fills it again: for new dates, or when a branch
changes tables in a way it can't do by itself (a rename). With any other DATABASE_URL it only starts the app, and
changes no tables. Never run `db:push` or `db:seed` against staging. Sign in as a
seeded persona with `GET /api/test-login?as=<admin|hr|manager|manager2|staff|booked>&secret=<TEST_MODE_SECRET>&to=/home`
(development builds only, `lib/test-mode.ts`), or `node scripts/test-browser.mjs <persona> [path] [--width=390]` for a
screenshot in `.test-shots/`. Personas: Lorna Reid (admin), Hannah Clarke (HR), Tommy Grant (manager of the Telmid
"Customer portal rebuild", no team yet), Grace Bennett (manager already on two projects), John Brown (staff,
Python/Flask, free), Kemar Lewis (staff, booked).

**Demo sign-in** (`demoLoginEnabled`, `actions/demo-login.ts`, `components/demo-sign-in.tsx`): the login page lists
the test accounts in a dropdown with "Sign in as", one click, no secret typed. On for a dev server with TEST_MODE_SECRET set and for staging with `DEMO_LOGIN=on` in its .env.local; never in
the production release (its release folder is checked, whatever .env.local says). Only `@planhr.test` accounts can be
signed in this way; one browser profile holds one sign-in, so two people at once need two profiles.

## Branches and deploys

`main` is production (https://planhr.squaremaxtech.com), `staging` is staging
(https://planhr-staging.squaremaxtech.com). Work goes feature branch → pull request into `staging` → tried there
→ the same feature branch into `main`. Never branch from `staging` or merge it into a feature branch. A push to
either branch deploys itself once the checks pass. Everything about the server is in docs/DEPLOY.md.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
