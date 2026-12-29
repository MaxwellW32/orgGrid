// A Postgres for development, on this machine: `npm run db:local` (leave it running; Ctrl+C stops it).
// Port 5546, user and password "planhr", database "planhr", data in .pgdata/ (git-ignored).
// Then, once: npm run db:push && npm run db:seed
import EmbeddedPostgres from "embedded-postgres";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const ADDRESS = "postgres://planhr:planhr@localhost:5546/planhr";
const dir = path.resolve(".pgdata");
const server = new EmbeddedPostgres({
  databaseDir: dir,
  user: "planhr",
  password: "planhr",
  port: 5546,
  persistent: true,
  // Windows initdb picks the system code page otherwise, which cannot store every name people have.
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

const stop = async () => {
  await server.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

if (!existsSync(path.join(dir, "PG_VERSION"))) await server.initialise();
await server.start();
try {
  const client = await connect("planhr", "postgres").catch(async (error) => {
    if (error.code !== "28P01") throw error; // no such login: made before the app was called PlanHR
    await moveToNewName();
    return connect("planhr", "postgres");
  });
  const { rows } = await client.query("select 1 from pg_database where datname = 'planhr'");
  if (!rows.length) await client.query("create database planhr encoding 'UTF8' template template0");
  await client.end();
  updateSettings();
} catch (error) {
  await server.stop();
  throw error;
}
console.log(`Postgres is ready: ${ADDRESS} (Ctrl+C to stop)`);
setInterval(() => {}, 1 << 30);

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
  console.log("Updated DATABASE_URL in .env.local to match. Restart npm run dev if it is running.");
}
