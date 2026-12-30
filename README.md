# PlanHR

Staffing and delivery for Bluepeak: people and skills, who is on which client project, and whether each SOW is
delivered on time. See AGENTS.md for what it does and how it is built, and docs/DEPLOY.md for the servers.

```
npm install
npm run dev           # http://localhost:3020
```

`npm run dev` makes `.env.local`, starts a practice database on your computer, fills it with made-up people and starts
the app. Pick a test account on the login page. Ctrl+C stops both. `npm run dev -- --fresh` starts over with new
made-up data.
