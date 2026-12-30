import { describe, expect, it } from "vitest";
import { ADDRESS, isPracticeAddress } from "./local-db.mjs";

// `npm run dev` changes tables, and with --fresh empties the database, only where this says yes.
describe("the practice database", () => {
  it("is the one on this computer", () => {
    expect(isPracticeAddress(ADDRESS)).toBe(true);
    expect(isPracticeAddress("postgresql://planhr:planhr@127.0.0.1:5546/planhr")).toBe(true);
  });

  it.each([
    "postgres://planhr_staging:x@planhr-staging.squaremaxtech.com:5432/planhr_staging?sslmode=verify-full",
    "postgres://planhr:planhr@planhr-staging.squaremaxtech.com:5546/planhr",
    "postgres://planhr:planhr@localhost:5432/planhr", // a tunnel to a server, or another Postgres
    "postgres://planhr:planhr@localhost:5546/planhr_prod",
    "postgres://planhr:planhr@localhost:5546/planhr?host=example.com",
    "postgres://localhost:5546@example.com/planhr",
    "",
    "not an address",
  ])("is not %s", (url) => {
    expect(isPracticeAddress(url)).toBe(false);
  });
});
