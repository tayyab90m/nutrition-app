import { spawnSync } from "node:child_process";
import { loadEnv, requireDatabaseUrl } from "./load-env";

/** Run a Prisma command with the repo-root environment loaded first. */
loadEnv();
requireDatabaseUrl();

// `pnpm run` puts node_modules/.bin on PATH, so the local prisma is found.
const result = spawnSync("prisma", process.argv.slice(2), {
  stdio: "inherit",
  env: process.env,
});
process.exit(result.status ?? 1);
