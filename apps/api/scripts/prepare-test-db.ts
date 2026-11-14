import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { useTestDatabase } from "../tests/testEnv";

/**
 * Recreate the test database from migrations and seed it, so every run starts
 * from the same known state (the food tests read seeded rows).
 */
useTestDatabase();

const dbPackage = resolve(__dirname, "../../../packages/db");
const result = spawnSync(
  "npx",
  ["prisma", "migrate", "reset", "--force", "--skip-generate"],
  { stdio: "inherit", cwd: dbPackage, env: process.env },
);
process.exit(result.status ?? 1);
