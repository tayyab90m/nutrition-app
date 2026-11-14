import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EnvError, loadEnv } from "../src/config/env";

const VALID = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
  JWT_SECRET: "a".repeat(32),
  JWT_REFRESH_SECRET: "b".repeat(32),
  COOKIE_SECRET: "c".repeat(32),
};

/**
 * A misconfigured process must not boot. These run without a database, which
 * is the point: the refusal happens before anything connects.
 */
describe("environment validation", () => {
  it("accepts a complete configuration", () => {
    const env = loadEnv({ ...VALID } as NodeJS.ProcessEnv);
    assert.equal(env.PORT, 4000);
    assert.equal(env.NODE_ENV, "development");
  });

  for (const missing of [
    "JWT_SECRET",
    "JWT_REFRESH_SECRET",
    "COOKIE_SECRET",
    "DATABASE_URL",
  ] as const) {
    it(`refuses to boot without ${missing}`, () => {
      const source = { ...VALID } as Record<string, string>;
      delete source[missing];

      assert.throws(
        () => loadEnv(source as NodeJS.ProcessEnv),
        (err: unknown) => {
          assert.ok(err instanceof EnvError);
          assert.ok(Object.keys(err.fieldErrors).includes(missing));
          return true;
        },
      );
    });
  }

  it("refuses a secret that is too short to be one", () => {
    assert.throws(
      () => loadEnv({ ...VALID, JWT_SECRET: "short" } as NodeJS.ProcessEnv),
      EnvError,
    );
  });

  it("refuses to reuse one secret for access and refresh tokens", () => {
    assert.throws(
      () =>
        loadEnv({
          ...VALID,
          JWT_REFRESH_SECRET: VALID.JWT_SECRET,
        } as NodeJS.ProcessEnv),
      (err: unknown) => {
        assert.ok(err instanceof EnvError);
        assert.ok("JWT_REFRESH_SECRET" in err.fieldErrors);
        return true;
      },
    );
  });

  it('refuses CORS_ORIGIN="*" in production', () => {
    assert.throws(
      () =>
        loadEnv({
          ...VALID,
          NODE_ENV: "production",
          CORS_ORIGIN: "*",
        } as NodeJS.ProcessEnv),
      (err: unknown) => {
        assert.ok(err instanceof EnvError);
        assert.ok("CORS_ORIGIN" in err.fieldErrors);
        return true;
      },
    );
  });

  it('allows CORS_ORIGIN="*" outside production, where it is only convenient', () => {
    const env = loadEnv({
      ...VALID,
      NODE_ENV: "development",
      CORS_ORIGIN: "*",
    } as NodeJS.ProcessEnv);
    assert.equal(env.CORS_ORIGIN, "*");
  });

  it("accepts an origin allowlist in production", () => {
    const env = loadEnv({
      ...VALID,
      NODE_ENV: "production",
      CORS_ORIGIN: "https://nutrifree.app,https://www.nutrifree.app",
    } as NodeJS.ProcessEnv);
    assert.equal(env.NODE_ENV, "production");
  });
});
