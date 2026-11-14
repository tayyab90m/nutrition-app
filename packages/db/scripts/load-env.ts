import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";

/**
 * Load the repo's environment for a command running inside `packages/db`.
 *
 * Both Prisma and `dotenv/config` look only in the directory the command runs
 * from, which under `pnpm --filter` is this package — so the repo-root `.env`,
 * where the connection string lives, is never seen.
 *
 * Anything already exported wins: `dotenv` does not overwrite. That is what
 * lets the test harness point DATABASE_URL at its throwaway database and keep
 * it through this.
 */
export function loadEnv(): void {
  const packageDir = resolve(__dirname, "..");
  const repoRoot = resolve(packageDir, "../..");
  for (const file of [resolve(repoRoot, ".env"), resolve(packageDir, ".env")]) {
    if (existsSync(file)) config({ path: file });
  }
}

export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error(
      [
        "DATABASE_URL is not set, so there is no database to talk to.",
        "",
        "Create a .env at the repo root with, for example:",
        '  DATABASE_URL="postgresql://nutrifree:nutrifree@localhost:5432/nutrifree?schema=public"',
        "",
        "apps/api/.env.example has the full set the API needs.",
      ].join("\n"),
    );
    process.exit(1);
  }
  return url;
}
