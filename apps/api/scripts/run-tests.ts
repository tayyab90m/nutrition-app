import { spawnSync } from "node:child_process";
import "dotenv/config";

/**
 * `pnpm test` at the repo root runs every package, including this one. The API
 * suite needs a live Postgres, which a contributor working on the web app has
 * no reason to have running — so with no TEST_DATABASE_URL configured we say
 * so and skip, rather than failing the whole monorepo. `pnpm test:db` is the
 * one that insists.
 */
if (!process.env.TEST_DATABASE_URL) {
  console.log(
    "@nutrifree/api: skipping HTTP tests — TEST_DATABASE_URL is not set.\n" +
      "  docker compose up -d && pnpm db:migrate && pnpm --filter @nutrifree/api test:db",
  );
  process.exit(0);
}

const result = spawnSync("pnpm", ["run", "test:db"], {
  stdio: "inherit",
  env: process.env,
});
process.exit(result.status ?? 1);
