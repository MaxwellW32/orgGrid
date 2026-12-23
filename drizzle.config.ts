import dotenv from "dotenv";
import { defineConfig } from "drizzle-kit";

dotenv.config({ path: [".env.local", ".env"], quiet: true });

// The schema is applied with `npm run db:push` locally (no migrations folder); deploys apply it themselves
// (scripts/deploy/schema.ts, docs/DEPLOY.md).
export default defineConfig({
  schema: "./db/schema.ts",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL! },
  verbose: true,
});
