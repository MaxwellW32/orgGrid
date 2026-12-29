# orgGrid

Staffing and delivery for Bluepeak: people and skills, who is on which client project, and whether each SOW is
delivered on time. See AGENTS.md for what it does and how it is built, and docs/DEPLOY.md for the servers.

```
npm install
npm run db:local      # leave running: a local Postgres on port 5546
npm run db:push
npm run db:seed       # Bluepeak demo data
npm run dev           # http://localhost:3020
```
