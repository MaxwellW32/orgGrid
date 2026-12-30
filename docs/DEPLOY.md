# Deploying PlanHR

Both copies run on the team VPS, behind nginx, with their own database in the server's Postgres 16.

| | Production | Staging |
| --- | --- | --- |
| Branch | `main` | `staging` |
| Address (`BETTER_AUTH_URL`) | https://planhr.squaremaxtech.com | https://planhr-staging.squaremaxtech.com |
| Checkout (source and `.env.local`) | `/var/www/planhr` | `/var/www/planhr-staging` |
| Builds | `/var/www/planhr-releases/production` | `/var/www/planhr-releases/staging` |
| pm2 app, port | `planhr`, 3020 | `planhr-staging`, 3021 |
| Database | `planhr_prod` | `planhr_staging` |

## How a deploy works

A push to `main` or `staging` runs the checks (typecheck, lint, unit tests, build). When they pass, GitHub Actions
asks the server's deploy gate for that exact commit (`.github/workflows/quality.yml` → `scripts/deploy/remote.sh` →
`/var/www/planhr-releases/gate.sh` → `./deploy.sh` in the checkout). The deploy key in GitHub's secrets can run
nothing but that gate.

`./deploy.sh` (`scripts/deploy/release.sh`):

1. waits for any other deploy on the server (one at a time, production and staging alike: one CPU);
2. pulls the branch; if the branch has moved past the commit GitHub checked, it stops, because the newer commit's
   own run deploys it;
3. builds the commit in its own folder under `releases/`, from git and never from files edited on the server;
4. brings the database up to the new code (next section), then builds;
5. starts the new build next to the old one, checks it answers `/api/health` locally and through the public
   address, then switches `current` and keeps the old one as `previous`. No downtime, and a failed start puts the
   old build back by itself;
6. removes from the database what the new code no longer uses.

Several merges at once: one deploy runs, the newest waiting one follows, and older waiting ones are skipped (GitHub's
concurrency group plus step 2). A deploy that has started is never cancelled halfway.

## Database changes

Every deploy compares `db/schema.ts` with the database (`scripts/deploy/schema.ts`) and backs the database up first
(`releases/<env>/shared/schema-backups`, the newest 10 kept).

- **Additions** (a table, a column that may be empty or has a default, an enum value, an index): applied
  automatically before the switch. The running build ignores what it does not know.
- **Removals** (a table, column, index or enum the code no longer has): applied automatically after the switch,
  when no running code uses them. A rollback past such a deploy warns which ones went.
- **Anything else stops the deploy before the build**, with the live app untouched and the reason on the GitHub
  run page: a **rename** (it looks like a removal plus an addition, and only a person knows which it is), a type
  change, a required column with no default, a new unique rule on a table with rows.

`npm run db:auto -- --dry-run` (with `.env.local` pointing at a database) prints what a deploy would do.

### Renames: the short maintenance window

Preferred, no downtime: do it in two releases. Add the new column and have the code write both, copy the data,
deploy; then remove the old column in a later commit, which the deploy drops by itself.

When that is too much for the change, agree a short window with the team, then on the server:

```
cd /var/www/planhr-staging     # staging first, then /var/www/planhr for production
pm2 stop planhr-staging        # the window starts: the site shows nginx's 502 page
npm run db:backup               # a JSON copy of every table in backups/<time>
git pull && npm ci && npm run db:push    # drizzle-kit asks "rename or new?" — answer rename
./deploy.sh                     # builds and starts the new code; the database already matches
```

`./deploy.sh` starts the app again whether or not pm2 had stopped it. Note the window's start and end in the team
chat.

## By hand on the server

```
ssh <app user>@<server>
cd /var/www/planhr                  # or /var/www/planhr-staging
./deploy.sh                          # pull and deploy this branch's newest commit
./deploy.sh status                   # what each environment runs
./deploy.sh rollback                 # put the previous build back
./deploy.sh rollback <release>       # or a kept one, by its folder name in releases/
pm2 logs planhr --lines 100         # the app's log; deploys log to releases/<env>/shared/logs/deploy.log
npm run user:add -- <email> "<Name>" admin    # add a person (or change their role)
```

Rolling production back from GitHub: Actions → "Roll back production" → Run workflow.

Changing `.env.local`: edit it in the checkout, then `pm2 reload planhr` (or `planhr-staging`). The running
build reads it through `releases/<env>/shared/app-env`.

## Turning AI suggestions on

They are off on a server until its `.env.local` has a key. Make one at https://platform.claude.com, add
`ANTHROPIC_API_KEY=…` in the checkout (staging first, with a spending limit on the key), then `pm2 reload`. The Admin page
says which way is on. `LOCAL_CLAUDE` does nothing in a release: it is for a laptop, on its owner's own plan.
The default model, Claude Opus 5.6, needs the account to allow 30-day data retention.

## The staging database from outside (temporary)

Laptops use a practice database of their own (`npm run dev`), so nobody needs this for everyday work. It was opened
when local dev shared the staging database, and can be closed (below). Until then, the server's Postgres accepts
**only** `planhr_staging` on database `planhr_staging` from anywhere, **only** over SSL (`hostssl` lines at the end
of `/etc/postgresql/16/main/pg_hba.conf`), and ufw has port 5432 open. Production's database still takes local
connections only. Postgres serves the Let's Encrypt certificate of planhr-staging.squaremaxtech.com (copied to
`/etc/postgresql/16/main/ssl/` and again on every renewal by `/etc/letsencrypt/renewal-hooks/deploy/planhr-postgres.sh`),
so clients check it with `sslmode=verify-full`:

```
DATABASE_URL=postgres://planhr_staging:<password>@planhr-staging.squaremaxtech.com:5432/planhr_staging?sslmode=verify-full
```

The password is the one in `/var/www/planhr-staging/.env.local`. The server's staging app keeps connecting through
127.0.0.1.

### Closing the staging database

When nobody needs it from outside any more:

```
sudo ufw delete allow 5432/tcp
sudo sed -i '/planhr_staging from anywhere/,/^hostssl planhr_staging .*::\/0/d' /etc/postgresql/16/main/pg_hba.conf
sudo systemctl reload postgresql@16-main
```

then make sure no laptop's `.env.local` still points at it. Change the staging password
too if it was shared (`sudo -u postgres psql -c "alter role planhr_staging password '...'"`, then the same in
`/var/www/planhr-staging/.env.local` and `pm2 reload planhr-staging`).

## Test accounts on staging

With `DEMO_LOGIN=on` in the staging checkout's `.env.local`, the staging login page lists the seeded test accounts
(Lorna, Hannah, Tommy, Grace, John, Kemar) in a dropdown, one click each. Anyone
who can open the staging site can use them, admin included, so it stays practice data only. The switch is read from the
environment file, so after changing it reload the app (`pm2 reload planhr-staging`). Production never shows it: the
check looks at the release folder, not only the file.

## First-time setup (done once)

1. On the server, as the app user: `sudo bash server-setup.sh you@example.com` (the file is `scripts/deploy/server-setup.sh`;
   copy it over or run it from a clone). It adds swap, starts Postgres, creates both databases and logins, the folders,
   each `.env.local` with fresh secrets (never printed), and the two https sites. The email becomes the first admin.
2. Clone into both folders (they already hold `.env.local`, which git ignores):
   `cd /var/www/planhr && git init -b main && git remote add origin git@github-planhr:MaxwellW32/<repository>.git && git fetch origin && git checkout -t origin/main`
   and the same with `staging` in `/var/www/planhr-staging`. The server reads the repository with a read-only
   deploy key (`~/.ssh/config` host `github-planhr`).
3. `bash scripts/deploy/prepare-vps.sh production` in `/var/www/planhr`, `... staging` in the staging folder. It
   also installs the deploy gate.
4. `./deploy.sh` in each folder for the first release. Its schema step creates every table.
5. GitHub repository secrets: `VPS_HOST` (the server's address), `VPS_USER` (the app user), `VPS_SSH_KEY` (the private half of
   a key used only for deploys), `VPS_HOST_KEY` (the server's `ssh-ed25519 ...` host key). The key's line in
   `~/.ssh/authorized_keys` starts `command="/var/www/planhr-releases/gate.sh",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty`.
   Environments `production` and `staging` exist on GitHub (Settings → Environments) so their runs are named.
6. Sign-in needs Google or email set up in each `.env.local` (the commented lines there), then `pm2 reload`. Invites
   and email links need the email lines; without them the Admin page says no invite was sent.
