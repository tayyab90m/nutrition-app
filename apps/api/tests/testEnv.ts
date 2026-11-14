import "dotenv/config";

/**
 * Point everything at TEST_DATABASE_URL before the app (or Prisma) reads
 * DATABASE_URL. The test database is reset on every run, so refuse to proceed
 * if it is missing or is the same database as development — a suite that wipes
 * the developer's own data is worse than no suite.
 */
export function useTestDatabase(): string {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) {
    throw new Error(
      "TEST_DATABASE_URL must be set to run tests (see apps/api/.env.example).",
    );
  }
  if (testUrl === process.env.DATABASE_URL) {
    throw new Error(
      "TEST_DATABASE_URL must differ from DATABASE_URL: the test database is wiped on every run.",
    );
  }
  process.env.DATABASE_URL = testUrl;
  process.env.NODE_ENV = "test";
  // Tests use the in-process rate-limit counters: a shared Redis would carry
  // one run's windows into the next.
  delete process.env.REDIS_URL;
  process.env.JWT_SECRET ??= "test-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET ??= "test-refresh-secret-at-least-32-characters";
  process.env.COOKIE_SECRET ??= "test-cookie-secret-at-least-32-characters";
  return testUrl;
}
