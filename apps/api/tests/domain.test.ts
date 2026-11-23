import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app";
import { createGuest, onboard, registerUser, uniqueEmail, type Identity } from "./helpers";

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
}

describe("profile, targets, plans, logs, foods, weigh-ins", () => {
  let app: FastifyInstance;
  let user: Identity;

  before(async () => {
    app = await buildApp({ logger: false });
    await app.ready();
    user = await registerUser(app);
    await onboard(app, user);
  });

  after(async () => {
    await app.close();
  });

  it("answers the health and readiness probes separately", async () => {
    const health = await app.inject({ method: "GET", url: "/health" });
    const ready = await app.inject({ method: "GET", url: "/ready" });

    assert.equal(health.statusCode, 200);
    assert.equal(health.json().status, "ok");
    assert.equal(ready.statusCode, 200);
    assert.equal(ready.json().checks.database, "ok");
    assert.ok(ready.json().rateLimitStore);
  });

  it("creates an email-only guest and rejects reuse without issuing a session", async () => {
    const email = uniqueEmail("email-only");
    const created = await app.inject({
      method: "POST", url: "/v1/auth/email", payload: { email: email.toUpperCase(), tokenDelivery: "body" },
    });
    assert.equal(created.statusCode, 201);
    assert.equal(created.json().user.email, email);
    assert.equal(created.json().user.kind, "guest");
    assert.equal(created.json().accessToken, undefined);
    assert.ok(created.cookies.some((cookie) => cookie.name === "nf_at" && cookie.httpOnly));

    const duplicate = await app.inject({ method: "POST", url: "/v1/auth/email", payload: { email } });
    assert.equal(duplicate.statusCode, 409);
    assert.equal(duplicate.cookies.length, 0);
  });

  it("restores website data across sessions, isolates users and rejects stale writes", async () => {
    const state = {
      answers: { name: "Test guest", height: 175, goal: "maintain" },
      region: "PK", seed: "seed", dayNonce: 0, tier: "medium",
      recentBySlot: {}, excludedRecipeIds: [],
      rotateMealsDaily: true,
      mealRotation: {
        date: "2026-11-20", current: { medium: { breakfast: "test-breakfast" } }, previous: {},
      },
      weighIns: [{ date: "2026-11-20", weightKg: 75 }],
      logs: [{ id: "test-log", date: "2026-11-20", label: "Banana", grams: 100,
        kcal: 89, proteinG: 1.1, fatG: 0.3, carbsG: 22.8, source: "search" }],
    };
    const save = await app.inject({
      method: "PUT", url: "/v1/sync", headers: user.headers,
      payload: { userId: user.userId, revision: 0, state },
    });
    assert.equal(save.statusCode, 200, save.body);
    assert.equal(save.json().revision, 1);
    const stale = await app.inject({
      method: "PUT", url: "/v1/sync", headers: user.headers,
      payload: { userId: user.userId, revision: 0, state },
    });
    assert.equal(stale.statusCode, 409);
    const other = await registerUser(app);
    const privateRead = await app.inject({ method: "GET", url: "/v1/sync", headers: other.headers });
    assert.equal(privateRead.json().state, null);
    const wrongUser = await app.inject({
      method: "PUT", url: "/v1/sync", headers: other.headers,
      payload: { userId: user.userId, revision: 1, state },
    });
    assert.equal(wrongUser.statusCode, 409);
    const restore = await app.inject({ method: "GET", url: "/v1/sync", headers: user.headers });
    assert.equal(restore.headers["cache-control"], "private, no-store");
    assert.deepEqual(restore.json().state, state);

    const owner = await app.prisma.user.findUniqueOrThrow({ where: { id: user.userId } });
    assert.ok(owner.email);
    const lookup = (email: string, headers = user.headers) => app.inject({
      method: "POST", url: "/v1/sync/open", headers, payload: { email },
    });
    const opened = await lookup(owner.email.toUpperCase());
    assert.equal(opened.statusCode, 200);
    assert.deepEqual(opened.json().state, state);
    assert.equal((await lookup(owner.email, other.headers)).statusCode, 404);
    assert.equal((await lookup(owner.email, {})).statusCode, 401);

    const assertEmailChange = async (email: string, headers = user.headers) =>
      app.inject({ method: "PATCH", url: "/v1/auth/email", headers, payload: { email } });
    const otherEmail = (await app.prisma.user.findUniqueOrThrow({ where: { id: other.userId } })).email;
    assert.ok(otherEmail);
    assert.equal((await assertEmailChange(otherEmail)).statusCode, 409);
    const nextEmail = uniqueEmail("updated");
    assert.equal((await assertEmailChange(nextEmail, {})).statusCode, 401);
    const updated = await assertEmailChange(nextEmail.toUpperCase());
    assert.equal(updated.statusCode, 200, updated.body);
    assert.equal(updated.json().user.id, user.userId);
    assert.equal(updated.json().user.email, nextEmail);
    assert.equal((await lookup(owner.email)).statusCode, 404);
    assert.deepEqual((await lookup(nextEmail)).json().state, state);

  });

  it("says there is no profile yet rather than inventing one", async () => {
    const fresh = await createGuest(app);
    const response = await app.inject({
      method: "GET",
      url: "/v1/profile",
      headers: fresh.headers,
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "no-profile");
  });

  it("patches one field and leaves the rest alone", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: "/v1/profile",
      headers: user.headers,
      payload: { activity: "active" },
    });

    assert.equal(response.statusCode, 200);
    const profile = response.json().profile;
    assert.equal(profile.activity, "active");
    assert.equal(profile.heightCm, 175);
    assert.equal(profile.goal, "lose");

    await app.inject({
      method: "PATCH",
      url: "/v1/profile",
      headers: user.headers,
      payload: { activity: "moderate" },
    });
  });

  it("carries dietary rules into the plan the solver builds", async () => {
    const vegan = await registerUser(app);
    await onboard(app, vegan, { vegan: true, vegetarian: true, region: "GB", dailyBudget: 8 });

    const response = await app.inject({
      method: "POST",
      url: "/v1/plans/generate",
      headers: vegan.headers,
    });

    assert.equal(response.statusCode, 201);
    const plans = response.json().plans as {
      meals: { recipe: { vegan: boolean; region: string } }[];
    }[];
    assert.equal(plans.length, 3);
    for (const plan of plans) {
      for (const meal of plan.meals) {
        assert.equal(meal.recipe.vegan, true);
        assert.equal(meal.recipe.region, "GB");
      }
    }
  });

  it("keeps the targets append-only", async () => {
    const before = await app.prisma.target.count({ where: { userId: user.userId } });
    await app.inject({
      method: "POST",
      url: "/v1/targets/compute",
      headers: user.headers,
    });
    const afterCount = await app.prisma.target.count({
      where: { userId: user.userId },
    });

    assert.equal(afterCount, before + 1);

    const history = await app.inject({
      method: "GET",
      url: "/v1/targets",
      headers: user.headers,
    });
    assert.ok((history.json().targets as unknown[]).length >= 2);
  });

  it("answers without appending when persist=false", async () => {
    const before = await app.prisma.target.count({ where: { userId: user.userId } });
    const response = await app.inject({
      method: "POST",
      url: "/v1/targets/compute?persist=false",
      headers: user.headers,
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.json().targetId, null);
    assert.ok(response.json().targets.kcal > 0);
    assert.equal(
      await app.prisma.target.count({ where: { userId: user.userId } }),
      before,
    );
  });

  it("generates all three tiers as three real choices", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/plans/generate",
      headers: user.headers,
    });

    assert.equal(response.statusCode, 201);
    const plans = response.json().plans as {
      tier: string;
      dailyCost: number;
      meals: unknown[];
      shoppingList: unknown[];
    }[];
    assert.deepEqual(
      plans.map((plan) => plan.tier).sort(),
      ["economic", "medium", "premium"],
    );
    for (const plan of plans) {
      assert.equal(plan.meals.length, 4);
      assert.ok(plan.shoppingList.length > 0);
      assert.ok(plan.dailyCost > 0);
    }
  });

  it("swaps one slot and leaves the others in place", async () => {
    const generated = await app.inject({
      method: "POST",
      url: "/v1/plans/generate?tier=economic",
      headers: user.headers,
    });
    const plan = generated.json().plans[0];
    const before = new Map<string, string>(
      plan.meals.map((meal: { slot: string; recipe: { id: string } }) => [
        meal.slot,
        meal.recipe.id,
      ]),
    );

    const response = await app.inject({
      method: "POST",
      url: `/v1/plans/${plan.id}/swap`,
      headers: user.headers,
      payload: { slot: "dinner" },
    });

    assert.equal(response.statusCode, 200);
    const swapped = response.json().plan;
    const after = new Map<string, string>(
      swapped.meals.map((meal: { slot: string; recipe: { id: string } }) => [
        meal.slot,
        meal.recipe.id,
      ]),
    );

    assert.notEqual(after.get("dinner"), before.get("dinner"));
    assert.equal(after.get("breakfast"), before.get("breakfast"));
    assert.equal(after.get("lunch"), before.get("lunch"));
    assert.equal(swapped.meals.length, 4);
    // The stored rows are replaced, not appended to.
    assert.equal(
      await app.prisma.planMeal.count({ where: { planId: plan.id } }),
      4,
    );
  });

  it("finds seeded foods by trigram similarity, typo and all", async () => {
    const exact = await app.inject({ method: "GET", url: "/v1/foods/search?q=rice" });
    assert.equal(exact.statusCode, 200);
    const foods = exact.json().foods as { name: string; per100g: { kcal: number } }[];
    assert.ok(foods.length > 0);
    assert.ok(foods.some((food) => food.name.toLowerCase().includes("rice")));
    assert.ok(foods[0]!.per100g.kcal > 0);

    const typo = await app.inject({ method: "GET", url: "/v1/foods/search?q=chiken" });
    assert.equal(typo.statusCode, 200);
    const matches = typo.json().foods as { name: string }[];
    assert.ok(
      matches.some((food) => food.name.toLowerCase().includes("chicken")),
      `pg_trgm found: ${matches.map((f) => f.name).join(", ")}`,
    );
  });

  it("ranks an exact alias match first, not a fuzzy name match", async () => {
    // "daal" is an alias of "Lentils, cooked" and appears in no food's name.
    // Scoring names only put "Dates" and "Dark chocolate" above it on 0.4 of
    // shared letters, which is the search failing in the language a Pakistani
    // user actually types.
    const response = await app.inject({
      method: "GET",
      url: "/v1/foods/search?q=daal",
    });

    assert.equal(response.statusCode, 200);
    const foods = response.json().foods as { name: string; aliases: string[] }[];
    assert.ok(foods.length > 0, "expected at least one match for 'daal'");
    assert.equal(
      foods[0]!.name,
      "Lentils, cooked",
      `ranked: ${foods.map((f) => f.name).join(", ")}`,
    );
  });

  it("ranks local-name aliases first across the seed table", async () => {
    for (const [alias, expected] of [
      ["khajoor", "Dates"],
      ["anda", "Egg, whole"],
      ["doodh", "Milk, whole"],
    ] as const) {
      const response = await app.inject({
        method: "GET",
        url: `/v1/foods/search?q=${alias}`,
      });
      const foods = response.json().foods as { name: string }[];
      assert.equal(
        foods[0]?.name,
        expected,
        `"${alias}" ranked: ${foods.map((f) => f.name).join(", ") || "nothing"}`,
      );
    }
  });

  it("tolerates a misspelt local name but not a merely similar one", async () => {
    // Measured against the seed table: these typos score 0.57-0.60 on the
    // alias they meant, while "saalan" (curry) scores only 0.43 on spinach's
    // "saag". The floor sits between them.
    for (const [typo, expected] of [
      ["khajur", "Dates"],
      ["dodh", "Milk, whole"],
      ["palk", "Spinach, cooked"],
      ["chana", "Chickpeas, cooked"],
    ] as const) {
      const response = await app.inject({
        method: "GET",
        url: `/v1/foods/search?q=${typo}&kind=foods`,
      });
      const foods = response.json().foods as { name: string }[];
      assert.equal(
        foods[0]?.name,
        expected,
        `"${typo}" ranked: ${foods.map((f) => f.name).join(", ") || "nothing"}`,
      );
    }

    // "saalan" is curry, not spinach. Matching it on "saag" was noise.
    const saalan = await app.inject({
      method: "GET",
      url: "/v1/foods/search?q=saalan&kind=foods",
    });
    const names = (saalan.json().foods as { name: string }[]).map((f) => f.name);
    assert.equal(
      names.includes("Spinach, cooked"),
      false,
      `saalan still returned: ${names.join(", ")}`,
    );
  });

  it("finds dishes the planner serves, which foods search alone could not", async () => {
    // These all returned nothing when only the per-100 g food table was
    // searched, even though the solver plans with them.
    for (const [query, expected] of [
      ["lassi", "Namkeen lassi"],
      ["paratha", "Anda paratha"],
      ["karahi", "Chicken karahi with roti"],
    ] as const) {
      const response = await app.inject({
        method: "GET",
        url: `/v1/foods/search?q=${query}`,
      });

      assert.equal(response.statusCode, 200);
      const recipes = response.json().recipes as { name: string }[];
      assert.ok(
        recipes.some((r) => r.name === expected),
        `"${query}" returned: ${recipes.map((r) => r.name).join(", ") || "nothing"}`,
      );
    }
  });

  it("keeps recipes and foods apart, since one is per serving", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/foods/search?q=chicken",
    });

    const body = response.json();
    assert.ok(Array.isArray(body.foods));
    assert.ok(Array.isArray(body.recipes));
    // Foods carry per100g; recipes carry perServing plus a serving weight.
    for (const food of body.foods) assert.ok(food.per100g);
    for (const recipe of body.recipes) {
      assert.equal(recipe.kind, "recipe");
      assert.ok(recipe.perServing);
      assert.equal(recipe.per100g, undefined);
      assert.ok(recipe.servingGrams > 0);
    }
  });

  it("narrows to one kind on request", async () => {
    const foodsOnly = await app.inject({
      method: "GET",
      url: "/v1/foods/search?q=lassi&kind=foods",
    });
    const recipesOnly = await app.inject({
      method: "GET",
      url: "/v1/foods/search?q=rice&kind=recipes",
    });

    assert.deepEqual(foodsOnly.json().recipes, []);
    assert.deepEqual(recipesOnly.json().foods, []);
  });

  it("ranks the user's region first without hiding other regions", async () => {
    const pk = await app.inject({
      method: "GET",
      url: "/v1/foods/search?q=porridge&region=PK&kind=recipes",
    });
    const gb = await app.inject({
      method: "GET",
      url: "/v1/foods/search?q=porridge&region=GB&kind=recipes",
    });

    const pkIds = (pk.json().recipes as { id: string }[]).map((r) => r.id).sort();
    const gbIds = (gb.json().recipes as { id: string }[]).map((r) => r.id).sort();
    // Same dishes either way; region only changes the order.
    assert.deepEqual(pkIds, gbIds);
    const gbFirst = (gb.json().recipes as { region: string }[])[0];
    if (gbFirst) assert.equal(gbFirst.region, "GB");
  });

  it("serves a single recipe by id, and 404s for one that is not there", async () => {
    const found = await app.inject({
      method: "GET",
      url: "/v1/foods/recipes/pk-lassi",
    });
    const missing = await app.inject({
      method: "GET",
      url: "/v1/foods/recipes/not-a-dish",
    });

    assert.equal(found.statusCode, 200);
    assert.equal(found.json().recipe.name, "Namkeen lassi");
    assert.ok(found.json().recipe.servingGrams > 0);
    assert.equal(missing.statusCode, 404);
  });

  it("logs a dish by servings rather than grams", async () => {
    const lookup = await app.inject({
      method: "GET",
      url: "/v1/foods/recipes/pk-lassi",
    });
    const recipe = lookup.json().recipe as {
      perServing: { kcal: number; proteinG: number };
      servingGrams: number;
    };

    const response = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: user.headers,
      payload: { recipeId: "pk-lassi", servings: 2, slot: "snack" },
    });

    assert.equal(response.statusCode, 201);
    const log = response.json().log;
    assert.equal(log.name, "Namkeen lassi");
    assert.equal(log.source, "recipe");
    assert.equal(log.kcal, Math.round(recipe.perServing.kcal * 2));
    assert.equal(log.grams, Math.round(recipe.servingGrams * 2));
  });

  it("defaults to one serving, and refuses an unknown dish", async () => {
    const single = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: user.headers,
      payload: { recipeId: "pk-lassi" },
    });
    const unknown = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: user.headers,
      payload: { recipeId: "not-a-dish" },
    });

    assert.equal(single.statusCode, 201);
    assert.equal(unknown.statusCode, 404);
  });

  it("serves a food's per-100 g figures and its portions", async () => {
    const search = await app.inject({ method: "GET", url: "/v1/foods/search?q=rice" });
    const id = (search.json().foods as { id: string }[])[0]!.id;

    const response = await app.inject({ method: "GET", url: `/v1/foods/${id}` });
    assert.equal(response.statusCode, 200);
    const food = response.json().food;
    assert.ok(food.per100g.kcal > 0);
    assert.ok(Array.isArray(food.portions));
  });

  it("logs a seeded food by portion label and does the gram conversion", async () => {
    const search = await app.inject({
      method: "GET",
      url: "/v1/foods/search?q=rice,%20cooked",
    });
    const food = (search.json().foods as {
      id: string;
      per100g: { kcal: number };
      portions: { label: string; grams: number }[];
    }[])[0]!;
    const portion = food.portions[0]!;

    const response = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: user.headers,
      payload: { foodId: food.id, portion: portion.label, slot: "lunch" },
    });

    assert.equal(response.statusCode, 201);
    const log = response.json().log;
    assert.equal(log.grams, portion.grams);
    assert.equal(
      log.kcal,
      Math.round(food.per100g.kcal * (portion.grams / 100)),
    );
    assert.equal(log.foodId, food.id);
  });

  it("refuses a portion label the food does not have", async () => {
    const search = await app.inject({ method: "GET", url: "/v1/foods/search?q=rice" });
    const id = (search.json().foods as { id: string }[])[0]!.id;

    const response = await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: user.headers,
      payload: { foodId: id, portion: "wheelbarrow" },
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "no-amount");
  });

  it("totals the day's logs it returns", async () => {
    const fresh = await createGuest(app);
    await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: fresh.headers,
      payload: { name: "A", grams: 100, kcal: 200, proteinG: 10, fatG: 5, carbsG: 20 },
    });
    await app.inject({
      method: "POST",
      url: "/v1/logs",
      headers: fresh.headers,
      payload: { name: "B", grams: 100, kcal: 300, proteinG: 20, fatG: 10, carbsG: 30 },
    });

    const response = await app.inject({
      method: "GET",
      url: "/v1/logs",
      headers: fresh.headers,
    });

    assert.deepEqual(response.json().totals, {
      kcal: 500,
      proteinG: 30,
      fatG: 15,
      carbsG: 50,
    });
    assert.equal(response.json().meta.total, 2);
  });

  it("keeps one weigh-in per day and moves the profile weight with it", async () => {
    const first = await app.inject({
      method: "POST",
      url: "/v1/weigh-ins",
      headers: user.headers,
      payload: { weightKg: 81.4, measuredOn: "2026-03-01" },
    });
    const correction = await app.inject({
      method: "POST",
      url: "/v1/weigh-ins",
      headers: user.headers,
      payload: { weightKg: 81.2, measuredOn: "2026-03-01" },
    });

    assert.equal(first.statusCode, 201);
    assert.equal(correction.statusCode, 201);
    assert.equal(correction.json().weighIn.id, first.json().weighIn.id);
    assert.equal(correction.json().weighIn.weightKg, 81.2);

    const profile = await app.prisma.profile.findUniqueOrThrow({
      where: { userId: user.userId },
    });
    assert.equal(profile.weightKg, 81.2);
  });

  it("adapts calories from real weigh-ins, via the engine", async () => {
    const adapting = await registerUser(app);
    await onboard(app, adapting, { weightKg: 95, goal: "lose" });

    // Dated relative to now, because /adapt only looks at the recent window.
    await app.inject({
      method: "POST",
      url: "/v1/weigh-ins",
      headers: adapting.headers,
      payload: { weightKg: 95, measuredOn: daysAgo(21) },
    });
    // Barely moved in three weeks: the engine should cut calories.
    await app.inject({
      method: "POST",
      url: "/v1/weigh-ins",
      headers: adapting.headers,
      payload: { weightKg: 94.9, measuredOn: daysAgo(0) },
    });

    const before = await app.inject({
      method: "GET",
      url: "/v1/targets/latest",
      headers: adapting.headers,
    });
    const previousKcal = before.json().target.kcal;

    const response = await app.inject({
      method: "POST",
      url: "/v1/targets/adapt",
      headers: adapting.headers,
      payload: { weeks: 12 },
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.ok(body.targets.kcal < previousKcal);
    assert.ok(body.adjustment.deltaKcal < 0);
    assert.ok(body.adjustment.reason.length > 0);
    assert.equal(
      (await app.prisma.target.findUniqueOrThrow({ where: { id: body.targetId } }))
        .source,
      "adapt",
    );
  });

  it("will not adapt from a single weigh-in", async () => {
    const thin = await registerUser(app);
    await onboard(app, thin);
    await app.inject({
      method: "POST",
      url: "/v1/weigh-ins",
      headers: thin.headers,
      payload: { weightKg: 82, measuredOn: daysAgo(3) },
    });

    const response = await app.inject({
      method: "POST",
      url: "/v1/targets/adapt",
      headers: thin.headers,
      payload: { weeks: 12 },
    });

    assert.equal(response.statusCode, 422);
    assert.equal(response.json().error.code, "not-enough-weigh-ins");
  });

  it("tells the client what onboarding still needs", async () => {
    const fresh = await createGuest(app);
    const response = await app.inject({
      method: "POST",
      url: "/v1/onboarding/step",
      headers: fresh.headers,
      payload: { answers: { heightCm: 180, weightKg: 75 } },
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.complete, false);
    assert.deepEqual(body.missing, ["age", "sex", "activity", "goal"]);
  });

  it("completes onboarding into a profile and a first target", async () => {
    const fresh = await createGuest(app);
    const response = await app.inject({
      method: "POST",
      url: "/v1/onboarding/complete",
      headers: fresh.headers,
      payload: {
        heightCm: 180,
        weightKg: 75,
        age: 29,
        sex: "male",
        activity: "moderate",
        goal: "gain",
        region: "GB",
        dailyBudget: 7,
      },
    });

    assert.equal(response.statusCode, 201);
    const body = response.json();
    assert.equal(body.profile.region, "GB");
    assert.ok(body.target.kcal > 0);
    assert.equal(body.safety.blockPrescription, false);
  });

  it("lists the launch regions without an account", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/v1/onboarding/regions",
    });

    assert.equal(response.statusCode, 200);
    const codes = (response.json().regions as { code: string }[]).map((r) => r.code);
    assert.ok(codes.includes("PK"));
    assert.ok(codes.includes("GB"));
    assert.ok(codes.includes("SA"));
    assert.ok(codes.includes("JP"));
  });
});
