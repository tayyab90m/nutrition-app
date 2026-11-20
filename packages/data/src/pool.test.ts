import {
  computeTargets,
  KCAL_TOLERANCE,
  PROTEIN_TOLERANCE_G,
  solveAllTiers,
  solveDayPlan,
  THREE_MEAL_SHARE,
  type DietaryRules,
  type Goal,
  type Profile,
  type Tier,
} from "@nutrifree/engine";
import { describe, expect, it } from "vitest";
import { ALL_RECIPES, recipesForRegion, REGIONS } from "./index";
import { COUNTRIES, poolRegionFor, recipesForCountry } from "./countries";
import { nutritionFor, searchFoods, SEED_FOODS } from "./foods";

const REGION_CODES = Object.keys(REGIONS);
const TIERS: Tier[] = ["economic", "medium", "premium"];
const GOALS: Goal[] = ["lose", "gain", "shape", "maintain"];

function profileFor(goal: Goal): Profile {
  return {
    heightCm: 172,
    weightKg: 78,
    age: 30,
    sex: "male",
    activity: "moderate",
    goal,
  };
}

describe("recipe pool integrity", () => {
  it("has a unique id for every recipe", () => {
    const ids = ALL_RECIPES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("quotes costs in the currency of its region", () => {
    for (const recipe of ALL_RECIPES) {
      const region = REGIONS[recipe.region];
      expect(region, `unknown region ${recipe.region}`).toBeDefined();
      expect(recipe.currency).toBe(region?.currency);
      expect(recipe.costPerServing).toBeGreaterThan(0);
    }
  });

  it("keeps stated calories consistent with stated macros", () => {
    for (const recipe of ALL_RECIPES) {
      const { kcal, proteinG, fatG, carbsG } = recipe.perServing;
      const fromMacros = proteinG * 4 + fatG * 9 + carbsG * 4;
      // Mixed-dish rounding; anything worse than 12% is a data error.
      expect(
        Math.abs(fromMacros - kcal) / kcal,
        `${recipe.id}: ${kcal} kcal vs ${fromMacros} from macros`,
      ).toBeLessThan(0.12);
    }
  });

  it("marks every vegan dish vegetarian too", () => {
    for (const recipe of ALL_RECIPES) {
      if (recipe.vegan) expect(recipe.vegetarian, recipe.id).toBe(true);
    }
  });

  it("gives every dish ingredients and a method", () => {
    for (const recipe of ALL_RECIPES) {
      expect(recipe.ingredients.length, recipe.id).toBeGreaterThan(0);
      expect(recipe.method.length, recipe.id).toBeGreaterThan(0);
      for (const ingredient of recipe.ingredients) {
        expect(ingredient.grams, `${recipe.id}/${ingredient.name}`).toBeGreaterThan(0);
      }
    }
  });

  it("limits juice to one small glass even at the largest snack portion", () => {
    const juiceRecipes = ALL_RECIPES.filter((recipe) => recipe.name.includes("juice"));
    expect(new Set(juiceRecipes.map((recipe) => recipe.region))).toEqual(new Set(REGION_CODES));
    for (const recipe of juiceRecipes) {
      const juice = recipe.ingredients.find((ingredient) => ingredient.name.endsWith("juice"));
      expect(juice, recipe.id).toBeDefined();
      expect(recipe.slots).toEqual(["snack"]);
      expect((juice?.grams ?? 0) * recipe.maxServings, recipe.id).toBeLessThanOrEqual(150);
    }
  });

  it("covers every slot in every tier of every region", () => {
    for (const code of REGION_CODES) {
      const pool = recipesForRegion(code);
      for (const slot of ["breakfast", "lunch", "dinner", "snack"] as const) {
        for (const tier of TIERS) {
          const available = pool.filter(
            (r) => r.slots.includes(slot) && r.tier === tier,
          );
          // Higher tiers inherit lower ones, so only economic must be complete.
          if (tier === "economic") {
            expect(
              available.length,
              `${code}/${tier}/${slot}`,
            ).toBeGreaterThanOrEqual(2);
          }
        }
      }
    }
  });
});

describe("the real pool solves real targets", () => {
  for (const code of REGION_CODES) {
    for (const goal of GOALS) {
      it(`${code}: hits calories for every tier on a ${goal} plan`, () => {
        const targets = computeTargets(profileFor(goal));
        const plans = solveAllTiers({
          pool: recipesForRegion(code),
          targets,
          region: code,
          seed: `${code}-${goal}`,
        });
        for (const tier of TIERS) {
          const plan = plans[tier];
          expect(
            Math.abs(plan.totals.kcal - targets.kcal),
            `${code}/${goal}/${tier}: ${plan.totals.kcal} vs ${targets.kcal}`,
          ).toBeLessThanOrEqual(targets.kcal * KCAL_TOLERANCE);
        }
      });
    }

    it(`${code}: gets more expensive with each tier`, () => {
      const targets = computeTargets(profileFor("lose"));
      const plans = solveAllTiers({
        pool: recipesForRegion(code),
        targets,
        region: code,
        seed: "cost",
      });
      expect(plans.economic.dailyCost).toBeLessThan(plans.medium.dailyCost);
      expect(plans.medium.dailyCost).toBeLessThan(plans.premium.dailyCost);
    });

    it(`${code}: spends less on the economic tier when a budget is stated`, () => {
      const region = REGIONS[code];
      if (!region) throw new Error(`missing region ${code}`);
      const pool = recipesForRegion(code);
      const targets = computeTargets(profileFor("maintain"));
      const shared = { pool, targets, region: code, seed: "budget" } as const;

      const blind = solveAllTiers(shared);
      const budgeted = solveAllTiers({
        ...shared,
        dailyBudget: region.defaultDailyBudget,
      });

      // Knowing the budget must not make the economic plan more expensive.
      expect(budgeted.economic.dailyCost).toBeLessThanOrEqual(
        blind.economic.dailyCost,
      );
      // It must fit what the user said they can actually spend.
      expect(budgeted.economic.withinStatedBudget).toBe(true);
    });

    it(`${code}: never trades protein away to save money`, () => {
      const region = REGIONS[code];
      if (!region) throw new Error(`missing region ${code}`);
      const pool = recipesForRegion(code);
      // A high protein target the cheap pool cannot reach: this is where cost
      // trimming used to strip protein, because the "stay in the window" guard
      // does nothing once the window is already out of reach.
      const targets = computeTargets({
        heightCm: 174,
        weightKg: 86,
        age: 32,
        sex: "male",
        activity: "moderate",
        goal: "lose",
      });
      const shared = { pool, targets, region: code, seed: "protein" } as const;

      const blind = solveAllTiers(shared);
      const budgeted = solveAllTiers({
        ...shared,
        dailyBudget: region.defaultDailyBudget,
      });

      for (const tier of TIERS) {
        const withBudget = budgeted[tier].totals.proteinG;
        const without = blind[tier].totals.proteinG;
        // Knowing the budget may change which dishes are chosen, and trading
        // 175 g for 169 g against a 172 g target is a fine way to save money.
        // What it must never do is make the protein fit worse.
        const allowedGap = Math.max(
          PROTEIN_TOLERANCE_G,
          Math.abs(without - targets.proteinG),
        );
        expect(
          Math.abs(withBudget - targets.proteinG),
          `${code}/${tier}: ${withBudget} g with a budget vs ${without} g without, target ${targets.proteinG} g`,
        ).toBeLessThanOrEqual(allowedGap);
      }
    });

    it(`${code}: keeps the three tiers distinct once a budget is known`, () => {
      const region = REGIONS[code];
      if (!region) throw new Error(`missing region ${code}`);
      const targets = computeTargets(profileFor("maintain"));
      const plans = solveAllTiers({
        pool: recipesForRegion(code),
        targets,
        region: code,
        dailyBudget: region.defaultDailyBudget,
        seed: "distinct",
      });

      // A budget-aware solver must not collapse every tier onto the cheapest
      // dishes — the three price points are the whole point of the product.
      expect(plans.economic.dailyCost).toBeLessThan(plans.medium.dailyCost);
      expect(plans.medium.dailyCost).toBeLessThan(plans.premium.dailyCost);
      expect(
        plans.premium.meals.some((m) => m.recipe.tier === "premium"),
        "premium plan served no premium dish",
      ).toBe(true);
    });

    it(`${code}: says so instead of pretending when the budget is too low`, () => {
      const targets = computeTargets(profileFor("gain"));
      const plan = solveAllTiers({
        pool: recipesForRegion(code),
        targets,
        region: code,
        dailyBudget: 1, // a deliberately impossible budget
        seed: "impossible",
      }).economic;

      expect(plan.withinTierBudget).toBe(false);
      expect(plan.costShareOfBudget).toBeGreaterThan(1);
      // It still returns a complete, honest plan.
      expect(plan.meals).toHaveLength(4);
      expect(plan.withinKcalTolerance).toBe(true);
    });

    for (const rules of [
      { label: "vegetarian", dietary: { vegetarian: true } },
      { label: "vegan", dietary: { vegan: true } },
      { label: "halal", dietary: { halal: true } },
      { label: "no peanuts", dietary: { allergies: ["peanuts"] } },
      { label: "no dairy", dietary: { allergies: ["dairy"] } },
    ]) {
      it(`${code}: still builds a plan for ${rules.label}`, () => {
        const targets = computeTargets(profileFor("maintain"));
        const plans = solveAllTiers({
          pool: recipesForRegion(code),
          targets,
          region: code,
          dietary: rules.dietary,
          seed: rules.label,
        });
        for (const tier of TIERS) {
          expect(plans[tier].meals, `${code}/${tier}`).toHaveLength(4);
        }
      });
    }
  }
});

describe("three meals a day, no price tier", () => {
  for (const code of REGION_CODES) {
    for (const goal of GOALS) {
      it(`${code}: hits calories over three meals on a ${goal} plan`, () => {
        const targets = computeTargets(profileFor(goal));
        const plan = solveDayPlan({
          pool: recipesForRegion(code),
          targets,
          region: code,
          slots: THREE_MEAL_SHARE,
          seed: `${code}-${goal}-three`,
        });

        expect(plan.meals.map((m) => m.slot)).toEqual([
          "breakfast",
          "lunch",
          "dinner",
        ]);
        expect(
          Math.abs(plan.totals.kcal - targets.kcal),
          `${code}/${goal}: ${plan.totals.kcal} vs ${targets.kcal}`,
        ).toBeLessThanOrEqual(targets.kcal * KCAL_TOLERANCE);
      });
    }

    for (const rules of [
      { label: "vegetarian", dietary: { vegetarian: true } },
      { label: "vegan", dietary: { vegan: true } },
      { label: "halal", dietary: { halal: true } },
      { label: "no dairy", dietary: { allergies: ["dairy"] } },
    ]) {
      it(`${code}: builds three meals for ${rules.label}`, () => {
        const targets = computeTargets(profileFor("maintain"));
        const plan = solveDayPlan({
          pool: recipesForRegion(code),
          targets,
          region: code,
          dietary: rules.dietary,
          slots: THREE_MEAL_SHARE,
          seed: `${code}-${rules.label}-three`,
        });
        expect(plan.meals).toHaveLength(3);
        expect(plan.withinKcalTolerance).toBe(true);
      });
    }

    it(`${code}: gets a vegetarian within reach of a high protein target`, () => {
      // The pool used to strand vegetarians ~60 g short, because every
      // meat-free main was a pulse dish. High-protein vegetarian mains fixed it.
      const targets = computeTargets(profileFor("lose"));
      const plan = solveDayPlan({
        pool: recipesForRegion(code),
        targets,
        region: code,
        dietary: { vegetarian: true },
        slots: THREE_MEAL_SHARE,
        seed: `${code}-veg-protein`,
      });
      expect(
        plan.totals.proteinG,
        `${code}: only ${plan.totals.proteinG} g of a ${targets.proteinG} g target`,
      ).toBeGreaterThanOrEqual(targets.proteinG * 0.75);
    });
  }
});

describe("seed food table", () => {
  it("has unique ids and per-100 g values", () => {
    const ids = SEED_FOODS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of SEED_FOODS) {
      expect(item.per100g.kcal, item.id).toBeGreaterThanOrEqual(0);
      expect(item.portions.length, item.id).toBeGreaterThan(0);
    }
  });

  it("finds foods by name, alias and partial match", () => {
    expect(searchFoods("chicken").map((f) => f.id)).toContain("chicken-breast");
    expect(searchFoods("daal").map((f) => f.id)).toContain("lentils-cooked");
    expect(searchFoods("anda").map((f) => f.id)).toContain("egg");
    expect(searchFoods("")).toHaveLength(0);
  });

  it("scales nutrition to the portion", () => {
    const egg = SEED_FOODS.find((f) => f.id === "egg");
    if (!egg) throw new Error("missing egg");
    // 155 kcal per 100 g → one 50 g egg is 78 kcal
    expect(nutritionFor(egg, 50).kcal).toBe(78);
  });
});

describe("no one is left without a plan", () => {
  // 241 of 1312 country-and-diet combinations used to come back with no
  // feasible day: the GB pool had no gluten-free breakfast at all, and the
  // single vegan gluten-free main got taken by an earlier slot.
  const profile: Profile = {
    heightCm: 175,
    weightKg: 82,
    age: 31,
    sex: "male",
    activity: "moderate",
    goal: "lose",
  };
  const targets = computeTargets(profile);

  const diets: [string, DietaryRules][] = [
    ["none", {}],
    ["halal", { halal: true }],
    ["vegetarian", { vegetarian: true }],
    ["vegan", { vegan: true }],
    ["vegan and halal", { vegan: true, halal: true }],
    ["nut allergy", { allergies: ["nuts"] }],
    ["gluten and dairy", { allergies: ["gluten", "dairy"] }],
    ["vegan and gluten", { vegan: true, allergies: ["gluten"] }],
    ["vegan and soy", { vegan: true, allergies: ["soy"] }],
  ];

  for (const [label, dietary] of diets) {
    it(`feeds every country on: ${label}`, () => {
      for (const country of COUNTRIES) {
        const day = solveDayPlan({
          pool: recipesForCountry(country.code),
          targets,
          region: poolRegionFor(country.code),
          dietary,
          seed: country.code,
        });
        expect(day.meals.length, `${country.name} on ${label}`).toBe(4);
      }
    });
  }
});
