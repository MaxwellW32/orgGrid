// The practice database: a Postgres on this computer with made-up people in it. `npm run dev` starts it by itself
// (scripts/dev.mjs); `npm run db:local` runs only the database, until Ctrl+C.
// Port 5546, user and password "planhr", database "planhr", data in .pgdata/ (git-ignored).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import pg from "pg";

export const ADDRESS = "postgres://planhr:planhr@localhost:5546/planhr";

/** True only for the practice database on this computer. Anything else may be shared, so nothing changes it by itself. */
export function isPracticeAddress(url) {
  try {
    const { protocol, hostname, port, pathname, search } = new URL(url);
    // `?host=` would send the connection somewhere else than the address says.
    return /^postgres(ql)?:$/.test(protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(hostname) && port === "5546" && pathname === "/planhr" && !/[?&]host/i.test(search);
  } catch {
    return false;
  }
}

/** Starts the practice database, or uses the one already running (`stop` then leaves it alone). */
export async function startDatabase({ onLog = console.log } = {}) {
  updateSettings();
  const alreadyRunning = await listening(5546);
  const stop = alreadyRunning ? async () => {} : await startServer(onLog);
  try {
    const client = await connect("planhr", "postgres").catch(async (error) => {
      if (error.code !== "28P01") throw error; // no such login: made before the app was called PlanHR
      await moveToNewName();
      return connect("planhr", "postgres");
    });
    const { rows } = await client.query("select 1 from pg_database where datname = 'planhr'");
    if (!rows.length) await client.query("create database planhr encoding 'UTF8' template template0");
    await client.end();
  } catch (error) {
    await stop();
    throw error;
  }
  return { alreadyRunning, stop };
}

async function startServer(onLog) {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  // The package stops the database the moment Ctrl+C arrives. Whoever calls this decides when: the app closes first.
  for (const signal of ["SIGINT", "SIGTERM"]) process.removeAllListeners(signal);
  const dir = path.resolve(".pgdata");
  const server = new EmbeddedPostgres({
    databaseDir: dir,
    user: "planhr",
    password: "planhr",
    port: 5546,
    persistent: true,
    // Windows initdb picks the system code page otherwise, which cannot store every name people have.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    // npm may skip the install script that makes these links on a Mac or Linux.
    autoRehydrateSymlinks: true,
    onLog,
    onError: onLog,
  });
  if (!existsSync(path.join(dir, "PG_VERSION"))) await server.initialise();
  await server.start();
  const closed = new Promise((resolve) => server.process.once("exit", resolve)).then(() => (server.process = undefined));
  return async () => {
    // Ctrl+C reaches Postgres too, and it closes by itself. On Windows the package can only force it, so wait a little.
    if (process.platform === "win32") await Promise.race([closed, sleep(2000)]);
    await server.stop();
  };
}

/** Empties the practice database: `npm run dev -- --fresh`. It can only reach the one on this computer. */
export async function emptyDatabase() {
  const client = await connect("planhr", "postgres");
  await client.query("drop database if exists planhr with (force)");
  await client.query("create database planhr encoding 'UTF8' template template0");
  await client.end();
}

export async function hasPeople() {
  const client = await connect("planhr", "planhr");
  const { rows } = await client.query("select exists (select 1 from users) as any");
  await client.end();
  return rows[0].any;
}

/** Whether something on this computer answers on the port. */
export async function listening(port) {
  const tries = ["127.0.0.1", "::1"].map(
    (host) =>
      new Promise((resolve) => {
        const done = (answer) => {
          socket.destroy();
          resolve(answer);
        };
        const socket = net.connect({ host, port, timeout: 1500 }, () => done(true));
        socket.on("error", () => done(false));
        socket.on("timeout", () => done(false));
      }),
  );
  return (await Promise.all(tries)).some(Boolean);
}

async function connect(name, database) {
  const client = new pg.Client({ host: "localhost", port: 5546, user: name, password: name, database });
  await client.connect();
  return client;
}

/**
 * The app was first called orgGrid, and so were this database, its login and the test accounts' addresses. Keeps the
 * data. The old login stays (Postgres will not drop the one it was set up with). Remove this once every laptop has run it.
 */
async function moveToNewName() {
  const old = await connect("orggrid", "postgres");
  await old.query("select pg_terminate_backend(pid) from pg_stat_activity where datname = 'orggrid'");
  const has = async (name) => (await old.query("select 1 from pg_database where datname = $1", [name])).rows.length > 0;
  if ((await has("orggrid")) && !(await has("planhr"))) await old.query("alter database orggrid rename to planhr");
  if (await has("planhr")) {
    const data = await connect("orggrid", "planhr");
    const { rows } = await data.query("select to_regclass('public.users') as users");
    if (rows[0].users) await data.query("update users set email = replace(email, '@orggrid.test', '@planhr.test') where email like '%@orggrid.test'");
    await data.end();
  }
  // Last, so a run that stops halfway starts over.
  await old.query("create role planhr superuser login password 'planhr'");
  await old.end();
  console.log("Your practice database now has the PlanHR name. Its data is still there.");
}

/** Points .env.local at the new name when it has exactly the old practice address. Nothing else in it is touched. */
function updateSettings() {
  if (!existsSync(".env.local")) return;
  const before = readFileSync(".env.local", "utf8");
  const after = before.replaceAll("postgres://orggrid:orggrid@localhost:5546/orggrid", ADDRESS);
  if (after === before) return;
  writeFileSync(".env.local", after);
  console.log("Updated DATABASE_URL in .env.local to the PlanHR name.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { alreadyRunning, stop } = await startDatabase();
  if (alreadyRunning) {
    console.log("Postgres is already running, in another terminal.");
  } else {
    const waiting = setInterval(() => {}, 1 << 30);
    for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop().then(() => clearInterval(waiting)));
    console.log(`Postgres is ready: ${ADDRESS} (Ctrl+C to stop)`);
  }
}
