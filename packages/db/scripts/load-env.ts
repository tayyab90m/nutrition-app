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
    fail([
      "DATABASE_URL is not set, so there is no database to talk to.",
      "",
      "Create a .env at the repo root with, for example:",
      '  DATABASE_URL="postgresql://nutrifree:nutrifree@localhost:5432/nutrifree?schema=public"',
      "",
      "apps/api/.env.example has the full set the API needs.",
    ]);
  }

  // Catch an unsubstituted placeholder before Prisma does. Its own message is
  // a wasm schema-validation error pointing at schema.prisma, which sends you
  // looking at the schema rather than at the command you just ran.
  if (/^<.*>$/.test(url.trim())) {
    fail([
      `DATABASE_URL is the literal placeholder ${url.trim()}.`,
      "",
      "Replace the whole thing, angle brackets included, with the real",
      "connection string. To avoid pasting it into a command at all:",
      "",
      '  read -rsp "Paste the URL: " U && DATABASE_URL="$U" pnpm db:migrate',
    ]);
  }

  if (!/^postgres(ql)?:\/\//.test(url)) {
    fail([
      "DATABASE_URL does not look like a Postgres connection string.",
      `It starts with: ${url.slice(0, 24)}...`,
      "",
      "It must begin with postgresql:// or postgres://",
    ]);
  }

  return url;
}

function fail(lines: string[]): never {
  console.error(lines.join("\n"));
  process.exit(1);
}
