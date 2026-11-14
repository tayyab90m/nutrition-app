import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app";
import { onboard, registerUser, type Identity } from "./helpers";

/**
 * The suite that matters most: user A must not be able to read or write a
 * single row belonging to user B, even knowing B's row ids exactly.
 *
 * Every case here hands A a real id of B's and checks both halves — that A is
 * refused, and that B's data is unchanged afterwards. "Refused" means 404 for
 * anything A does not own: a 403 would confirm the row exists.
 */
describe("authorization — one user cannot reach another's data", () => {
  let app: FastifyInstance;
  let alice: Identity;
  let bob: Identity;
  let bobPlanId: string;
  let bobLogId: string;
  let bobWeighInId: string;
  let bobTargetId: string;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();

    alice = await registerUser(app);
    bob = await registerUser(app);

    await onboard(app, alice, { weightKg: 90, goal: "lose" });
    const bobTargets = await onboard(app, bob, { weightKg: 62, goal: "gain" });
    bobTargetId = bobTargets.targetId;

    const plan = await app.inject({
      method: "POST",
      url: "/v1/plans/generate?tier=medium",
      headers: bob.headers,
    });
    assert.equal(plan.statusCode, 201);
    bobPlanId = plan.json().plans[0].id;

    const log = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: bob.headers,
      payload: {
        name: "Bob's chicken karahi",
        grams: 300,
        kcal: 520,
        proteinG: 42,
        fatG: 28,
        carbsG: 14,
      },
    });
    bobLogId = log.json().log.id;

    const weighIn = await app.inject({
      method: "POST",
      url: "/v1/weigh-ins",
      headers: bob.headers,
      payload: { weightKg: 62, measuredOn: "2026-01-05" },
    });
    bobWeighInId = weighIn.json().weighIn.id;
  });

  after(async () => {
    await app.close();
  });

  it("cannot read another user's plan by id", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/v1/plans/${bobPlanId}`,
      headers: alice.headers,
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.body.includes("karahi"), false);
  });

  it("cannot swap a meal in another user's plan", async () => {
    const before = await app.prisma.planMeal.findMany({
      where: { planId: bobPlanId },
      orderBy: { position: "asc" },
    });

    const response = await app.inject({
      method: "POST",
      url: `/v1/plans/${bobPlanId}/swap`,
      headers: alice.headers,
      payload: { slot: "lunch" },
    });
    assert.equal(response.statusCode, 404);

    const afterRows = await app.prisma.planMeal.findMany({
      where: { planId: bobPlanId },
      orderBy: { position: "asc" },
    });
    assert.deepEqual(
      afterRows.map((row) => row.recipeId),
      before.map((row) => row.recipeId),
    );
  });

  it("lists only its own plans", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/plans",
      headers: alice.headers,
    });

    const ids = (response.json().plans as { id: string }[]).map((p) => p.id);
    assert.equal(ids.includes(bobPlanId), false);
  });

  it("cannot delete another user's food log", async () => {
    const response = await app.inject({
      method: "DELETE",
      url: `/v1/logs/${bobLogId}`,
      headers: alice.headers,
    });

    assert.equal(response.statusCode, 404);
    const still = await app.prisma.foodLog.findUnique({ where: { id: bobLogId } });
    assert.notEqual(still, null);
  });

  it("lists only its own food logs", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/logs",
      headers: alice.headers,
    });

    const logs = response.json().logs as { id: string }[];
    assert.equal(logs.some((log) => log.id === bobLogId), false);
  });

  it("cannot delete another user's weigh-in", async () => {
    const response = await app.inject({
      method: "DELETE",
      url: `/v1/weigh-ins/${bobWeighInId}`,
      headers: alice.headers,
    });

    assert.equal(response.statusCode, 404);
    const still = await app.prisma.weighIn.findUnique({
      where: { id: bobWeighInId },
    });
    assert.notEqual(still, null);
  });

  it("sees only its own weigh-ins", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/weigh-ins",
      headers: alice.headers,
    });

    const ids = (response.json().weighIns as { id: string }[]).map((w) => w.id);
    assert.equal(ids.includes(bobWeighInId), false);
  });

  it("sees only its own profile, never another user's", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/profile",
      headers: alice.headers,
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.json().profile.weightKg, 90);
    assert.equal(response.json().profile.goal, "lose");
  });

  it("writing a profile changes only the writer's row", async () => {
    await app.inject({
      method: "PATCH",
      url: "/v1/profile",
      headers: alice.headers,
      payload: { weightKg: 88 },
    });

    const bobProfile = await app.prisma.profile.findUniqueOrThrow({
      where: { userId: bob.userId },
    });
    assert.equal(bobProfile.weightKg, 62);
    assert.equal(bobProfile.goal, "gain");
  });

  it("sees only its own target history", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/targets",
      headers: alice.headers,
    });

    const ids = (response.json().targets as { id: string }[]).map((t) => t.id);
    assert.equal(ids.includes(bobTargetId), false);
  });

  it("exports only its own data", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/privacy/export",
      headers: alice.headers,
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.user.id, alice.userId);
    assert.equal(response.body.includes(bob.userId), false);
    assert.equal(response.body.includes("karahi"), false);
  });

  it("cannot replay another user's idempotency key", async () => {
    const key = `shared-key-${Date.now()}`;
    const bobWrite = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: { ...bob.headers, "idempotency-key": key },
      payload: { name: "Bob's rice", grams: 150, kcal: 195, proteinG: 4, fatG: 0.5, carbsG: 42 },
    });
    assert.equal(bobWrite.statusCode, 201);

    // The same key from Alice is a different key: it is scoped per user, so
    // she gets her own row and not a copy of Bob's response.
    const aliceWrite = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: { ...alice.headers, "idempotency-key": key },
      payload: { name: "Alice's roti", grams: 60, kcal: 170, proteinG: 5, fatG: 3, carbsG: 32 },
    });
    assert.equal(aliceWrite.statusCode, 201);
    assert.equal(aliceWrite.json().log.name, "Alice's roti");
    assert.equal(aliceWrite.headers["idempotent-replay"], undefined);
  });

  it("refuses every authenticated route with no token at all", async () => {
    const routes: [string, string][] = [
      ["GET", "/v1/profile"],
      ["PUT", "/v1/profile"],
      ["POST", "/v1/targets/compute"],
      ["GET", "/v1/targets/latest"],
      ["POST", "/v1/plans/generate"],
      ["GET", "/v1/plans"],
      ["GET", `/v1/plans/${bobPlanId}`],
      ["POST", `/v1/plans/${bobPlanId}/swap`],
      ["POST", "/v1/logs"],
      ["GET", "/v1/logs"],
      ["POST", "/v1/weigh-ins"],
      ["GET", "/v1/weigh-ins"],
      ["GET", "/v1/privacy/export"],
      ["DELETE", "/v1/privacy/account"],
      ["POST", "/v1/onboarding/complete"],
    ];

    for (const [method, url] of routes) {
      const response = await app.inject({ method: method as "GET", url });
      assert.equal(
        response.statusCode,
        401,
        `${method} ${url} answered ${response.statusCode}`,
      );
    }
  });

  it("refuses a token for a user who has since been deleted", async () => {
    const doomed = await registerUser(app);
    await app.inject({
      method: "DELETE",
      url: "/v1/privacy/account",
      headers: doomed.headers,
      payload: { confirm: "DELETE MY ACCOUNT" },
    });

    const response = await app.inject({
      method: "GET",
      url: "/v1/profile",
      headers: doomed.headers,
    });
    assert.equal(response.statusCode, 401);
  });
});
