// `npm run dev`: everything needed to work on PlanHR, in one command. http://localhost:3020
//   1. makes .env.local when there is none, with secrets of its own
//   2. starts the practice database on this computer (scripts/local-db.mjs)
//   3. brings its tables up to date with this branch, and fills it with made-up people when it is empty
//   4. starts the app; Ctrl+C stops both
//
//   npm run dev -- --fresh     empty the practice database first and fill it again
//
// When .env.local points at any other database, 2 and 3 are skipped: other people may use it.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/** Something the person at the keyboard can fix: shown as it is, without a stack trace. */
class Problem extends Error {}

const say = (text) => console.log(`  ${text}`);
const args = process.argv.slice(2).filter((arg) => arg !== "--fresh");
const fresh = process.argv.includes("--fresh");
let database;

try {
  if (!existsSync("node_modules/embedded-postgres")) throw new Problem("The packages aren't installed yet. Run this first, then npm run dev again:\n  npm install");
  const local = await import("./local-db.mjs");
  const { parse } = await import("dotenv");

  if (!args.some((arg) => /^(-p|--port)/.test(arg)) && (await local.listening(3020))) {
    throw new Problem("Something is already running on port 3020, most likely the app in another terminal.\nOpen http://localhost:3020, or stop that one first (Ctrl+C in its terminal).");
  }
  if (!existsSync(".env.local")) makeSettings(local.ADDRESS);

  // Every address the app or our scripts would use, read the way they read them.
  const read = (file) => (existsSync(file) ? parse(readFileSync(file)) : {});
  const env = { ...read(".env"), ...read(".env.local"), ...process.env };
  const addresses = [env.DATABASE_URL, env.DATABASE_URL_DIRECT].filter(Boolean);
  if (!env.DATABASE_URL) throw new Problem(`.env.local has no DATABASE_URL. Add this line for a database on this computer:\n  DATABASE_URL=${local.ADDRESS}`);

  if (addresses.every(local.isPracticeAddress)) await prepareDatabase(local);
  else if (fresh) throw new Problem("--fresh only empties the practice database on this computer, and .env.local points at another one. Nothing was changed.");
  else say("Using the database in .env.local as it is. It isn't the practice one on this computer, so other people may use it.");

  await runApp();
} catch (error) {
  if (!(error instanceof Problem)) throw error;
  console.error(`\n${error.message}\n`);
  process.exitCode = 1;
} finally {
  await database?.stop();
}

function makeSettings(address) {
  const secret = () => randomBytes(32).toString("base64url");
  const lines = [
    "# Made by npm run dev. The database is on this computer only, so nothing here can reach staging or production.",
    `DATABASE_URL=${address}`,
    `BETTER_AUTH_SECRET=${secret()}`,
    "BETTER_AUTH_URL=http://localhost:3020",
    `TEST_MODE_SECRET=${secret()}`,
  ];
  writeFileSync(".env.local", `${lines.join("\n")}\n`, { mode: 0o600 });
  say("Made your settings file (.env.local).");
}

async function prepareDatabase(local) {
  const log = [];
  say("Starting your practice database…");
  try {
    database = await local.startDatabase({ onLog: (message) => log.push(String(message).trim()) });
  } catch (error) {
    throw new Problem(`The practice database didn't start.\n${[error?.message, ...log.slice(-8)].filter(Boolean).join("\n")}`);
  }
  if (fresh) await local.emptyDatabase();

  const tables = await runScript("scripts/deploy/schema.ts", local.ADDRESS);
  if (tables.code === 2) {
    throw new Problem(`${tables.output}\n\nThis branch changes the tables in a way that can't be done by itself. Start over with new made-up data:\n  npm run dev -- --fresh`);
  }
  if (tables.code !== 0) throw new Problem(`The practice database couldn't be brought up to date.\n${tables.output}`);
  if (/Applied \d+/.test(tables.output)) say("Brought its tables up to date with this branch.");

  if (!(await local.hasPeople())) {
    say("Filling it with made-up people and projects…");
    const seed = await runScript("scripts/seed.ts", local.ADDRESS);
    if (seed.code !== 0) throw new Problem(`The made-up data didn't go in.\n${seed.output}`);
  }
  say("Practice database ready. Nothing you do in it reaches anyone else.");
}

/** Runs one of our scripts on the practice database, whatever .env.local says by then. */
function runScript(script, address) {
  return new Promise((resolve) => {
    const env = { ...process.env, DATABASE_URL: address, DATABASE_URL_DIRECT: address, PLANHR_SCHEMA_ENV: "practice" };
    const child = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", script], { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => (output += data));
    child.on("close", (code) => resolve({ code, output: output.trim() }));
  });
}

/** The app, until it closes. Ctrl+C reaches it directly; staying alive meanwhile lets the database close after it. */
function runApp() {
  return new Promise((resolve) => {
    const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--port", "3020", ...args], { stdio: "inherit" });
    process.on("SIGINT", () => {});
    process.on("SIGTERM", () => app.kill());
    app.on("exit", (code) => {
      process.exitCode = code ?? 0;
      resolve();
    });
  });
}
