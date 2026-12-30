/**
 * Adds a person from the command line, or changes the role of one who exists: how the first people get in on a
 * new database without the Admin screen (ADMIN_EMAILS covers the very first admin too).
 *
 *   npm run user:add -- <email> "<Full name>" [staff|manager|hr|admin]    (role defaults to staff)
 *
 * They then sign in with Google or an email link at that address. Reads DATABASE_URL from .env.local.
 */
import "./load-env";
import { Pool } from "pg";
import { ROLES, type Role } from "../lib/constants";

const [email, name, role = "staff"] = process.argv.slice(2);
if (!email?.includes("@") || !name || !ROLES.includes(role as Role)) {
  console.error(`Usage: npm run user:add -- <email> "<Full name>" [${ROLES.join("|")}]`);
  process.exit(2);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  const address = email!.trim().toLowerCase();
  const existing = await pool.query<{ id: string; role: string }>("select id, role from users where lower(email) = $1", [address]);
  if (existing.rows[0]) {
    await pool.query("update users set role = $2, active = true, updated_at = now() where id = $1", [existing.rows[0].id, role]);
    console.log(`${address} already exists; role is now ${role} and the account is active.`);
    return;
  }
  const id = crypto.randomUUID();
  await pool.query("insert into users (id, name, email, role, email_verified) values ($1, $2, $3, $4, true)", [id, name, address, role]);
  await pool.query(
    "insert into audit_log (id, entity_type, entity_id, action, summary) values ($1, 'user', $2, 'created', $3)",
    [crypto.randomUUID(), id, `Added ${name} (${role}) from the command line`],
  );
  console.log(`Added ${name} <${address}> as ${role}. They can sign in now.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(() => pool.end());
