import { describe, expect, it } from "vitest";
import {
  KCAL_TOLERANCE,
  NoFeasiblePlanError,
  PROTEIN_TOLERANCE_G,
  SLOT_SHARE,
  solveAllTiers,
  solveDayPlan,
  swapMeal,
} from "./solver.js";
import type { Recipe } from "./recipes.js";
import type { MealSlot, Tier } from "./types.js";

/**
 * A synthetic pool. The engine stays I/O-free, so these fixtures stand in for
 * the real regional pool that lives in `@nutrifree/data`.
 */
function recipe(
  id: string,
  tier: Tier,
  slots: MealSlot[],
  kcal: number,
  proteinG: number,
  cost: number,
  overrides: Partial<Recipe> = {},
): Recipe {
  return {
    id,
    name: id,
    slots,
    tier,
    region: "PK",
    cuisine: "test",
    perServing: {
      kcal,
      proteinG,
      fatG: Math.round((kcal * 0.25) / 9),
      carbsG: Math.round((kcal - proteinG * 4 - kcal * 0.25) / 4),
    },
    costPerServing: cost,
    currency: "PKR",
    vegetarian: true,
    vegan: false,
    halal: true,
    allergens: [],
    ingredients: [{ name: `${id}-ingredient`, grams: 100, aisle: "pantry" }],
    method: ["Cook it."],
    minServings: 0.5,
    maxServings: 3,
    ...overrides,
  };
}

const pool: Recipe[] = [
  recipe("eco-breakfast-a", "economic", ["breakfast"], 420, 18, 40),
  recipe("eco-breakfast-b", "economic", ["breakfast"], 380, 24, 45),
  recipe("eco-lunch-a", "economic", ["lunch", "dinner"], 600, 26, 70),
  recipe("eco-lunch-b", "economic", ["lunch", "dinner"], 550, 34, 85),
  recipe("eco-dinner-a", "economic", ["dinner"], 580, 30, 75),
  recipe("eco-snack-a", "economic", ["snack"], 200, 9, 25),
  recipe("eco-snack-b", "economic", ["snack"], 240, 14, 30),
  recipe("med-breakfast-a", "medium", ["breakfast"], 450, 30, 90),
  recipe("med-lunch-a", "medium", ["lunch", "dinner"], 620, 45, 180),
  recipe("med-dinner-a", "medium", ["dinner"], 600, 48, 200),
  recipe("med-snack-a", "medium", ["snack"], 220, 18, 70),
  recipe("pre-breakfast-a", "premium", ["breakfast"], 470, 36, 220),
  recipe("pre-lunch-a", "premium", ["lunch", "dinner"], 640, 52, 420),
  recipe("pre-dinner-a", "premium", ["dinner"], 610, 55, 480),
  recipe("pre-snack-a", "premium", ["snack"], 230, 22, 160),
  recipe("meat-dinner", "medium", ["dinner"], 590, 50, 190, {
    vegetarian: false,
    vegan: false,
  }),
  recipe("nut-snack", "economic", ["snack"], 250, 10, 35, {
    allergens: ["peanuts"],
  }),
];

const targets = { kcal: 2200, proteinG: 150 };

describe("solveDayPlan", () => {
  it("fills every meal slot exactly once", () => {
    const plan = solveDayPlan({ pool, targets, tier: "medium", region: "PK" });
    expect(plan.meals.map((m) => m.slot)).toEqual([
      "breakfast",
      "lunch",
      "dinner",
      "snack",
    ]);
    const ids = plan.meals.map((m) => m.recipe.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("lands inside ±5% of the calorie target for every tier", () => {
    const plans = solveAllTiers({ pool, targets, region: "PK" });
    for (const [tier, plan] of Object.entries(plans)) {
      expect(
        Math.abs(plan.totals.kcal - targets.kcal),
        `${tier} total was ${plan.totals.kcal}`,
      ).toBeLessThanOrEqual(targets.kcal * KCAL_TOLERANCE);
      expect(plan.withinKcalTolerance).toBe(true);
    }
  });

  it("lands inside 10 g of the protein target where the pool allows it", () => {
    const plans = solveAllTiers({ pool, targets, region: "PK" });
    for (const tier of ["medium", "premium"] as const) {
      const plan = plans[tier];
      expect(
        Math.abs(plan.totals.proteinG - targets.proteinG),
        `${tier} protein was ${plan.totals.proteinG}`,
      ).toBeLessThanOrEqual(PROTEIN_TOLERANCE_G);
    }
  });

  it("gets cheaper as the tier gets cheaper", () => {
    const plans = solveAllTiers({ pool, targets, region: "PK" });
    expect(plans.economic.dailyCost).toBeLessThan(plans.medium.dailyCost);
    expect(plans.medium.dailyCost).toBeLessThan(plans.premium.dailyCost);
  });

  it("reports cost as a share of the stated budget", () => {
    const plan = solveDayPlan({
      pool,
      targets,
      tier: "economic",
      region: "PK",
      dailyBudget: 500,
    });
    expect(plan.costShareOfBudget).toBeCloseTo(plan.dailyCost / 500, 2);
    expect(plan.withinStatedBudget).toBe(plan.dailyCost <= 500);
  });

  it("is deterministic for the same seed", () => {
    const a = solveDayPlan({ pool, targets, tier: "medium", region: "PK", seed: "u1" });
    const b = solveDayPlan({ pool, targets, tier: "medium", region: "PK", seed: "u1" });
    expect(a.meals.map((m) => m.recipe.id)).toEqual(
      b.meals.map((m) => m.recipe.id),
    );
  });

  it("keeps economic plans to cheaper dishes", () => {
    const plan = solveDayPlan({ pool, targets, tier: "economic", region: "PK" });
    expect(plan.meals.every((m) => m.recipe.tier === "economic")).toBe(true);
  });

  it("honours vegetarian rules", () => {
    const plan = solveDayPlan({
      pool,
      targets,
      tier: "premium",
      region: "PK",
      dietary: { vegetarian: true },
    });
    expect(plan.meals.every((m) => m.recipe.vegetarian)).toBe(true);
  });

  it("honours allergies", () => {
    const plan = solveDayPlan({
      pool,
      targets,
      tier: "economic",
      region: "PK",
      dietary: { allergies: ["Peanuts"] },
    });
    expect(plan.meals.some((m) => m.recipe.id === "nut-snack")).toBe(false);
  });

  it("never serves a dish the user excluded", () => {
    const first = solveDayPlan({ pool, targets, tier: "medium", region: "PK" });
    const rejected = first.meals[0]?.recipe.id ?? "";
    const second = solveDayPlan({
      pool,
      targets,
      tier: "medium",
      region: "PK",
      dietary: { excludedRecipeIds: [rejected] },
    });
    expect(second.meals.map((m) => m.recipe.id)).not.toContain(rejected);
  });

  it("throws rather than inventing a meal when nothing fits", () => {
    expect(() =>
      solveDayPlan({
        pool,
        targets,
        tier: "economic",
        region: "PK",
        dietary: { vegan: true },
      }),
    ).toThrow(NoFeasiblePlanError);
  });

  it("reports an empty region as unsolvable", () => {
    expect(() =>
      solveDayPlan({ pool, targets, tier: "medium", region: "GB" }),
    ).toThrow(NoFeasiblePlanError);
  });

  it("builds a shopping list scaled by servings and grouped by aisle", () => {
    const plan = solveDayPlan({ pool, targets, tier: "medium", region: "PK" });
    const expectedGrams = plan.meals.reduce(
      (sum, m) => sum + Math.round(100 * m.servings),
      0,
    );
    const listGrams = plan.shoppingList.reduce((sum, i) => sum + i.grams, 0);
    expect(listGrams).toBe(expectedGrams);
    expect(plan.shoppingList).toHaveLength(plan.meals.length);
  });
});

describe("slot shares", () => {
  it("sum to a full day", () => {
    const total = Object.values(SLOT_SHARE).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 10);
  });
});

describe("swapMeal", () => {
  it("replaces the dish in one slot and leaves the others alone", () => {
    const plan = solveDayPlan({ pool, targets, tier: "premium", region: "PK" });
    const before = plan.meals.find((m) => m.slot === "lunch");
    const swapped = swapMeal(plan, "lunch", { pool, targets, region: "PK" });
    const after = swapped.meals.find((m) => m.slot === "lunch");

    expect(after?.recipe.id).not.toBe(before?.recipe.id);
    expect(swapped.meals.find((m) => m.slot === "dinner")?.recipe.id).toBe(
      plan.meals.find((m) => m.slot === "dinner")?.recipe.id,
    );
  });

  it("keeps the day inside the calorie window after a swap", () => {
    const plan = solveDayPlan({ pool, targets, tier: "medium", region: "PK" });
    const swapped = swapMeal(plan, "breakfast", { pool, targets, region: "PK" });
    expect(swapped.withinKcalTolerance).toBe(true);
  });

  it("returns the plan unchanged when there is no alternative", () => {
    const narrow = pool.filter((r) => r.slots.includes("snack") === false || r.id === "eco-snack-a");
    const plan = solveDayPlan({ pool: narrow, targets, tier: "economic", region: "PK" });
    const swapped = swapMeal(plan, "snack", { pool: narrow, targets, region: "PK" });
    expect(swapped.meals.find((m) => m.slot === "snack")?.recipe.id).toBe(
      "eco-snack-a",
    );
  });
});
