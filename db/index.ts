import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// One connection pool per process. In development the module re-evaluates on every edit, so the pool is kept on
// globalThis instead of leaking a new set of connections each time.
const globalForDb = globalThis as unknown as { orggridPoolV1?: Pool };

const pool =
  globalForDb.orggridPoolV1 ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    keepAlive: true,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 20_000,
    statement_timeout: 15_000,
    query_timeout: 20_000,
  });

if (process.env.NODE_ENV !== "production") globalForDb.orggridPoolV1 = pool;

export const db = drizzle(pool, { schema });

export type Db = typeof db;
/** The handle a transaction callback receives; DAL helpers accept either `db` or a `tx`. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;
