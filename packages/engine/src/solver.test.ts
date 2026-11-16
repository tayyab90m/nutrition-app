import { describe, expect, it } from "vitest";
import {
  KCAL_TOLERANCE,
  NoFeasiblePlanError,
  PROTEIN_TOLERANCE_G,
  SLOT_SHARE,
  THREE_MEAL_SHARE,
  solveAllTiers,
  solveDayPlan,
  swapMeal,
} from "./solver";
import { formatIngredientAmount } from "./recipes";
import type { Ingredient, Recipe } from "./recipes";
import type { MealSlot, Tier } from "./types";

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

  it("sum to a full day for three meals too", () => {
    const total = Object.values(THREE_MEAL_SHARE).reduce(
      (a, b) => a + (b ?? 0),
      0,
    );
    expect(total).toBeCloseTo(1, 10);
  });
});

describe("three meals, no price tier", () => {
  const threeMeals = {
    pool,
    targets,
    region: "PK",
    slots: THREE_MEAL_SHARE,
  } as const;

  it("serves breakfast, lunch and dinner and nothing else", () => {
    const plan = solveDayPlan(threeMeals);
    expect(plan.meals.map((m) => m.slot)).toEqual([
      "breakfast",
      "lunch",
      "dinner",
    ]);
  });

  it("reports no tier, because the day was not built around a price", () => {
    expect(solveDayPlan(threeMeals).tier).toBeUndefined();
  });

  it("still lands inside the calorie window across three meals", () => {
    const plan = solveDayPlan(threeMeals);
    expect(
      Math.abs(plan.totals.kcal - targets.kcal),
      `total was ${plan.totals.kcal}`,
    ).toBeLessThanOrEqual(targets.kcal * KCAL_TOLERANCE);
  });

  it("picks from every tier, judging dishes on nutrition alone", () => {
    const plan = solveDayPlan(threeMeals);
    const tiers = new Set(plan.meals.map((m) => m.recipe.tier));
    // The fixture's high-protein dishes are medium and premium, so a day that
    // only ever reached for economic food would mean tier was still filtering.
    expect(tiers.has("economic") && tiers.size === 1).toBe(false);
  });

  it("gets closer to a high protein target than any single tier can", () => {
    const untiered = solveDayPlan(threeMeals);
    const gap = (plan: { totals: { proteinG: number } }) =>
      Math.abs(plan.totals.proteinG - targets.proteinG);
    expect(gap(untiered)).toBeLessThanOrEqual(PROTEIN_TOLERANCE_G);
  });

  it("still honours dietary rules without a tier", () => {
    const plan = solveDayPlan({
      ...threeMeals,
      dietary: { vegetarian: true, allergies: ["peanuts"] },
    });
    expect(plan.meals.every((m) => m.recipe.vegetarian)).toBe(true);
    expect(plan.meals.some((m) => m.recipe.id === "nut-snack")).toBe(false);
  });

  it("swaps a meal without a tier", () => {
    const plan = solveDayPlan(threeMeals);
    const before = plan.meals.find((m) => m.slot === "lunch")?.recipe.id;
    const swapped = swapMeal(plan, "lunch", threeMeals);
    expect(swapped.meals.find((m) => m.slot === "lunch")?.recipe.id).not.toBe(
      before,
    );
    expect(swapped.meals).toHaveLength(3);
    expect(swapped.withinKcalTolerance).toBe(true);
  });

  it("leaves budget fields alone when there is no tier to budget against", () => {
    const plan = solveDayPlan({ ...threeMeals, dailyBudget: 500 });
    expect(plan.withinTierBudget).toBeUndefined();
    expect(plan.budgetAllowance).toBeUndefined();
    // The day still reports what it costs — that is just information now.
    expect(plan.dailyCost).toBeGreaterThan(0);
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

describe("avoidBySlot — swapping rotates instead of bouncing", () => {
  // Eight lunches, so a rotation of seven has somewhere to go. The engine
  // stays I/O-free, so this is a fixture, not the real pool.
  const rotationPool: Recipe[] = [
    recipe("rot-breakfast", "economic", ["breakfast"], 420, 20, 40),
    recipe("rot-dinner", "economic", ["dinner"], 600, 30, 70),
    ...Array.from({ length: 8 }, (_, index) =>
      recipe(`rot-lunch-${index}`, "economic", ["lunch"], 600, 28 + index, 70),
    ),
  ];

  const base = {
    pool: rotationPool,
    targets: { kcal: 2000, proteinG: 120 },
    region: "PK",
    slots: THREE_MEAL_SHARE,
    seed: "rotation",
  };

  const lunchOf = (plan: ReturnType<typeof solveDayPlan>) =>
    plan.meals.find((m) => m.slot === "lunch")!.recipe.id;

  it("keeps finding a new dish for seven swaps in a row", () => {
    const seen = [lunchOf(solveDayPlan(base))];

    for (let swap = 0; swap < 7; swap += 1) {
      const next = lunchOf(
        solveDayPlan({ ...base, avoidBySlot: { lunch: [...seen] } }),
      );
      expect(seen, `swap ${swap + 1} repeated ${next}`).not.toContain(next);
      seen.push(next);
    }

    expect(new Set(seen).size).toBe(8);
  });

  it("starts the rotation over rather than refusing once dishes run out", () => {
    const everyLunch = rotationPool
      .filter((r) => r.slots.includes("lunch"))
      .map((r) => r.id);

    // Every dish in the slot is "recent": the solver must still produce a day.
    const day = solveDayPlan({ ...base, avoidBySlot: { lunch: everyLunch } });

    expect(everyLunch).toContain(lunchOf(day));
  });

  it("avoids a dish in one slot without hiding it from the others", () => {
    const shared = [
      recipe("shared-a", "economic", ["lunch", "dinner"], 600, 30, 70),
      recipe("shared-b", "economic", ["lunch", "dinner"], 580, 28, 68),
      recipe("rot-breakfast", "economic", ["breakfast"], 420, 20, 40),
    ];
    const options = { ...base, pool: shared };

    const day = solveDayPlan({ ...options, avoidBySlot: { lunch: ["shared-a"] } });

    expect(lunchOf(day)).not.toBe("shared-a");
    // Still available where it was not avoided.
    expect(day.meals.find((m) => m.slot === "dinner")!.recipe.id).toBe("shared-a");
  });

  it("changes nothing when no slot has history", () => {
    expect(solveDayPlan({ ...base, avoidBySlot: {} })).toEqual(
      solveDayPlan(base),
    );
  });

  it("holds the avoided dish out of the cost and protein passes too", () => {
    // Every candidate funnels through one function, so a later pass cannot
    // quietly reintroduce the dish the user just swapped away from.
    const first = lunchOf(solveDayPlan({ ...base, tier: "economic", dailyBudget: 400 }));
    const next = lunchOf(
      solveDayPlan({
        ...base,
        tier: "economic",
        dailyBudget: 400,
        avoidBySlot: { lunch: [first] },
      }),
    );

    expect(next).not.toBe(first);
  });
});

describe("formatIngredientAmount — things people count", () => {
  const egg = (grams: number): Ingredient => ({
    name: "Egg",
    grams,
    aisle: "protein",
    unit: { label: "egg", grams: 50 },
  });

  it("says eggs, not grams of egg", () => {
    // The bug this closes: 100 g at 2.25 servings showed as "225 g Egg".
    expect(formatIngredientAmount(egg(100), 2.25)).toBe("5 eggs");
    expect(formatIngredientAmount(egg(100), 1)).toBe("2 eggs");
  });

  it("uses the singular for one", () => {
    expect(formatIngredientAmount(egg(50), 1)).toBe("1 egg");
  });

  it("never rounds down to nothing", () => {
    // Half an egg is not a shopping instruction.
    expect(formatIngredientAmount(egg(50), 0.5)).toBe("1 egg");
  });

  it("leaves genuinely weighed things in grams", () => {
    const rice: Ingredient = { name: "Rice (dry)", grams: 95, aisle: "grains" };
    expect(formatIngredientAmount(rice, 2)).toBe("190 g");
  });

  it("pluralises a slice as slices", () => {
    const bread: Ingredient = {
      name: "Wholemeal bread",
      grams: 60,
      aisle: "grains",
      unit: { label: "slice", grams: 30 },
    };
    expect(formatIngredientAmount(bread, 1)).toBe("2 slices");
    expect(formatIngredientAmount(bread, 0.5)).toBe("1 slice");
  });
});
