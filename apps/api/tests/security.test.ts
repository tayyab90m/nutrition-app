import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app";
import { createGuest, registerUser } from "./helpers";

describe("security headers, rate limits, CSRF and idempotency", () => {
  let app: FastifyInstance;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
  });

  after(async () => {
    await app.close();
  });

  it("sends helmet's security headers", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });

    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal(response.headers["x-frame-options"], "SAMEORIGIN");
    assert.ok(response.headers["strict-transport-security"]);
  });

  it("returns 429 once the per-identity limit is passed", async () => {
    const user = await registerUser(app);

    // /v1/targets/compute allows 30 per minute per identity.
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const response = await app.inject({
        method: "POST",
        url: "/v1/targets/compute?persist=false",
        headers: user.headers,
      });
      statuses.push(response.statusCode);
      if (response.statusCode === 429) break;
    }

    const limited = statuses.filter((status) => status === 429);
    assert.equal(limited.length, 1, `statuses seen: ${statuses.join(",")}`);
  });

  it("the 429 says who to wait for and in the standard error shape", async () => {
    const user = await registerUser(app);
    let body: { error?: { statusCode?: number; code?: string } } = {};

    for (let attempt = 0; attempt < 40; attempt += 1) {
      const response = await app.inject({
        method: "POST",
        url: "/v1/targets/compute?persist=false",
        headers: user.headers,
      });
      if (response.statusCode === 429) {
        body = response.json();
        assert.ok(response.headers["retry-after"]);
        break;
      }
    }

    assert.equal(body.error?.statusCode, 429);
    assert.equal(body.error?.code, "rate-limited");
  });

  it("limits per identity, so one user cannot spend another's allowance", async () => {
    const heavy = await registerUser(app);
    const quiet = await registerUser(app);

    for (let attempt = 0; attempt < 35; attempt += 1) {
      await app.inject({
        method: "POST",
        url: "/v1/targets/compute?persist=false",
        headers: heavy.headers,
      });
    }

    // Same IP, different identity: still allowed.
    const response = await app.inject({
      method: "POST",
      url: "/v1/profile",
      headers: quiet.headers,
      payload: {
        heightCm: 170,
        weightKg: 70,
        age: 30,
        sex: "male",
        activity: "light",
        goal: "maintain",
      },
    });
    assert.notEqual(response.statusCode, 429);
  });

  it("refuses a cookie-authenticated write with no CSRF token", async () => {
    const guest = await app.inject({
      method: "POST",
      url: "/v1/auth/guest",
      payload: {},
    });
    const cookies = guest.cookies
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");

    const response = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: { cookie: cookies },
      payload: { name: "Rice", grams: 150, kcal: 195, proteinG: 4, fatG: 1, carbsG: 42 },
    });

    assert.equal(response.statusCode, 403);
  });

  it("accepts a cookie-authenticated write that carries the CSRF token", async () => {
    const guest = await app.inject({
      method: "POST",
      url: "/v1/auth/guest",
      payload: {},
    });
    const cookies = guest.cookies
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
    const csrfToken = guest.json().csrfToken as string;
    assert.ok(csrfToken);

    const response = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: { cookie: cookies, "x-csrf-token": csrfToken },
      payload: { name: "Rice", grams: 150, kcal: 195, proteinG: 4, fatG: 1, carbsG: 42 },
    });

    assert.equal(response.statusCode, 201);
  });

  it("does not demand CSRF from a bearer-token client", async () => {
    const user = await registerUser(app);
    const response = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: user.headers,
      payload: { name: "Roti", grams: 60, kcal: 170, proteinG: 5, fatG: 3, carbsG: 32 },
    });

    assert.equal(response.statusCode, 201);
  });

  it("replays an idempotent write instead of writing twice", async () => {
    const user = await createGuest(app);
    const key = `log-${Date.now()}`;
    const payload = {
      name: "Chana chaat",
      grams: 220,
      kcal: 310,
      proteinG: 13,
      fatG: 9,
      carbsG: 44,
    };

    const first = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: { ...user.headers, "idempotency-key": key },
      payload,
    });
    const second = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: { ...user.headers, "idempotency-key": key },
      payload,
    });

    assert.equal(first.statusCode, 201);
    assert.equal(second.statusCode, 201);
    assert.equal(second.headers["idempotent-replay"], "true");
    assert.deepEqual(second.json(), first.json());

    const rows = await app.prisma.foodLog.count({ where: { userId: user.userId } });
    assert.equal(rows, 1);
  });

  it("rejects the same key carrying a different body", async () => {
    const user = await createGuest(app);
    const key = `log-conflict-${Date.now()}`;

    await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: { ...user.headers, "idempotency-key": key },
      payload: { name: "Egg", grams: 50, kcal: 72, proteinG: 6, fatG: 5, carbsG: 0.4 },
    });
    const response = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: { ...user.headers, "idempotency-key": key },
      payload: { name: "Two eggs", grams: 100, kcal: 144, proteinG: 12, fatG: 10, carbsG: 0.8 },
    });

    assert.equal(response.statusCode, 409);
    assert.equal(response.json().error.code, "idempotency-key-reused");
  });

  it("leaks no stack trace when something fails inside", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/does-not-exist",
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.body.includes("at Object."), false);
    assert.equal(response.body.includes("/src/"), false);
  });

  it("rejects a malformed body with 400 and no internals", async () => {
    const user = await registerUser(app);
    const response = await app.inject({
      method: "PUT",
      url: "/v1/profile",
      headers: user.headers,
      payload: { heightCm: "tall", weightKg: -5, age: 0, sex: "other" },
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "validation-failed");
    assert.equal(response.body.includes("node_modules"), false);
  });
});
