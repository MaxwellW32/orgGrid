// A Postgres for development, on this machine: `npm run db:local` (leave it running; Ctrl+C stops it).
// Port 5546, user and password "orggrid", database "orggrid", data in .pgdata/ (git-ignored).
// Then, once: npm run db:push && npm run db:seed
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(".pgdata");
const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: "orggrid",
  password: "orggrid",
  port: 5546,
  persistent: true,
  // Windows initdb picks the system code page otherwise, which cannot store every name people have.
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});

if (!existsSync(path.join(dir, "PG_VERSION"))) await pg.initialise();
await pg.start();
const client = pg.getPgClient();
await client.connect();
const { rows } = await client.query("select 1 from pg_database where datname = 'orggrid'");
if (!rows.length) await client.query("create database orggrid encoding 'UTF8' template template0");
await client.end();
console.log("Postgres is ready: postgres://orggrid:orggrid@localhost:5546/orggrid (Ctrl+C to stop)");

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
