import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import {
  computeTargets,
  solveDayPlan,
  type Profile as EngineProfile,
} from "@nutrifree/engine";
import { ALL_RECIPES } from "@nutrifree/data";
import { buildApp } from "../src/app";
import { registerUser, type Identity } from "./helpers";

/**
 * The rule this file exists to hold: the API never computes a number a second
 * way. For the same profile, what the server answers has to be exactly what
 * `@nutrifree/engine` produces — which is also exactly what the client shows
 * while it is offline. Not close; equal.
 */
describe("engine parity — the API's numbers are the engine's numbers", () => {
  let app: FastifyInstance;
  let user: Identity;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
    user = await registerUser(app);
  });

  after(async () => {
    await app.close();
  });

  const cases: { name: string; profile: EngineProfile }[] = [
    {
      name: "male, moderate, losing",
      profile: {
        heightCm: 175,
        weightKg: 82,
        age: 31,
        sex: "male",
        activity: "moderate",
        goal: "lose",
      },
    },
    {
      name: "female, light, shaping, with body fat measured",
      profile: {
        heightCm: 163,
        weightKg: 58,
        age: 26,
        sex: "female",
        activity: "light",
        goal: "shape",
        bodyFatPct: 31,
      },
    },
    {
      name: "male, athlete, gaining",
      profile: {
        heightCm: 188,
        weightKg: 74,
        age: 22,
        sex: "male",
        activity: "athlete",
        goal: "gain",
      },
    },
    {
      name: "female, sedentary, losing — hits the 1,200 kcal floor",
      profile: {
        heightCm: 152,
        weightKg: 47,
        age: 54,
        sex: "female",
        activity: "sedentary",
        goal: "lose",
      },
    },
  ];

  for (const testCase of cases) {
    it(`matches computeTargets exactly: ${testCase.name}`, async () => {
      const { profile } = testCase;
      await app.inject({
        method: "PUT",
        url: "/v1/profile",
        headers: user.headers,
        payload: {
          heightCm: profile.heightCm,
          weightKg: profile.weightKg,
          age: profile.age,
          sex: profile.sex,
          activity: profile.activity,
          goal: profile.goal,
          ...(profile.bodyFatPct !== undefined
            ? { bodyFatPct: profile.bodyFatPct }
            : {}),
        },
      });

      const response = await app.inject({
        method: "POST",
        url: "/v1/targets/compute",
        headers: user.headers,
      });
      assert.equal(response.statusCode, 200);

      // The engine is called here with the same profile the API stored, and
      // the two objects must be identical field for field.
      const expected = computeTargets({
        ...profile,
        pregnantOrBreastfeeding: false,
        eatingDisorderHistory: false,
        diabetic: false,
        dietary: {
          halal: false,
          vegetarian: false,
          vegan: false,
          allergies: [],
          excludedRecipeIds: [],
        },
      });

      assert.deepEqual(response.json().targets, expected);
    });
  }

  it("stores exactly what it answered, down to the floor flag", async () => {
    const profile = cases[3]!.profile;
    await app.inject({
      method: "PUT",
      url: "/v1/profile",
      headers: user.headers,
      payload: {
        heightCm: profile.heightCm,
        weightKg: profile.weightKg,
        age: profile.age,
        sex: profile.sex,
        activity: profile.activity,
        goal: profile.goal,
      },
    });
    const response = await app.inject({
      method: "POST",
      url: "/v1/targets/compute",
      headers: user.headers,
    });

    const answered = response.json().targets;
    assert.equal(answered.kcal, 1200);
    assert.equal(answered.flooredToMinimum, true);

    const stored = await app.prisma.target.findUniqueOrThrow({
      where: { id: response.json().targetId },
    });
    assert.equal(stored.kcal, answered.kcal);
    assert.equal(stored.proteinG, answered.proteinG);
    assert.equal(stored.fatG, answered.fatG);
    assert.equal(stored.carbsG, answered.carbsG);
    assert.equal(stored.bmr, answered.bmr);
    assert.equal(stored.tdee, answered.tdee);
    assert.equal(stored.flooredToMinimum, true);
  });

  it("generates the plan the engine's solver would generate", async () => {
    const profile: EngineProfile = {
      heightCm: 175,
      weightKg: 82,
      age: 31,
      sex: "male",
      activity: "moderate",
      goal: "lose",
    };
    await app.inject({
      method: "PUT",
      url: "/v1/profile",
      headers: user.headers,
      payload: { ...profile, region: "PK", dailyBudget: 700 },
    });
    const computed = await app.inject({
      method: "POST",
      url: "/v1/targets/compute",
      headers: user.headers,
    });
    const targets = computed.json().targets;

    const response = await app.inject({
      method: "POST",
      url: "/v1/plans/generate?tier=medium",
      headers: user.headers,
    });
    assert.equal(response.statusCode, 201);
    const plan = response.json().plans[0];

    // Same pool, same targets, same seed — the engine is deterministic, so the
    // plan the API stored must be the plan the solver produces here.
    const expected = solveDayPlan({
      pool: ALL_RECIPES,
      targets: { kcal: targets.kcal, proteinG: targets.proteinG },
      tier: "medium",
      region: "PK",
      dietary: {
        halal: false,
        vegetarian: false,
        vegan: false,
        allergies: [],
        excludedRecipeIds: [],
      },
      dailyBudget: 700,
      seed: user.userId,
    });

    assert.deepEqual(
      plan.meals.map((meal: { recipe: { id: string }; servings: number }) => ({
        id: meal.recipe.id,
        servings: meal.servings,
      })),
      expected.meals.map((meal) => ({
        id: meal.recipe.id,
        servings: meal.servings,
      })),
    );
    assert.deepEqual(plan.totals, expected.totals);
    assert.equal(plan.dailyCost, expected.dailyCost);
    assert.equal(plan.withinKcalTolerance, expected.withinKcalTolerance);
    assert.equal(plan.withinProteinTolerance, expected.withinProteinTolerance);
    assert.equal(plan.withinStatedBudget, expected.withinStatedBudget);
    assert.deepEqual(plan.shoppingList, expected.shoppingList);
  });

  it("will not prescribe numbers when the engine's safety rails are up", async () => {
    const minor = await registerUser(app);
    await app.inject({
      method: "PUT",
      url: "/v1/profile",
      headers: minor.headers,
      payload: {
        heightCm: 170,
        weightKg: 60,
        age: 16,
        sex: "female",
        activity: "moderate",
        goal: "lose",
      },
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/targets/compute",
      headers: minor.headers,
    });

    assert.equal(response.statusCode, 422);
    assert.equal(response.json().error.code, "safety-rails");
    // Nothing was written: there is no target to accidentally show later.
    const stored = await app.prisma.target.count({ where: { userId: minor.userId } });
    assert.equal(stored, 0);
  });

  it("stops at the profile when onboarding hits a safety rail", async () => {
    const atRisk = await registerUser(app);
    const response = await app.inject({
      method: "POST",
      url: "/v1/onboarding/complete",
      headers: atRisk.headers,
      payload: {
        heightCm: 170,
        weightKg: 46,
        age: 24,
        sex: "female",
        activity: "light",
        goal: "lose",
      },
    });

    assert.equal(response.statusCode, 201);
    const body = response.json();
    assert.equal(body.target, null);
    assert.equal(body.safety.blockPrescription, true);
    assert.ok(body.profile.weightKg === 46);
    assert.ok(body.disclaimer.length > 0);
  });
});
