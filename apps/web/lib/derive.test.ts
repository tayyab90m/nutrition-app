import { describe, expect, it } from "vitest";
import { recipesForCountry } from "@nutrifree/data";
import { derive, previousMenusForDate } from "./derive";
import { askedSteps, buildDraft, nextStep, type AnswerMap, type Draft } from "./onboarding";
import { useStore } from "./store";
import { TIERS } from "./tiers";

const complete: Draft = {
  region: "PK",
  sex: "male",
  age: 30,
  heightCm: 172,
  weightKg: 78,
  activity: "moderate",
  goal: "maintain",
  dietary: {},
  dailyBudget: 600,
};

const options = {
  seed: "web-tiers",
  excludedRecipeIds: [] as string[],
  dayNonce: 0,
  recentBySlot: {},
  tier: "medium" as const,
};

describe("derive planner", () => {
  it("solves all three price tiers and opens on the selected one", () => {
    const derived = derive(complete, options);

    expect(derived.days?.economic).toBeDefined();
    expect(derived.days?.medium).toBeDefined();
    expect(derived.days?.premium).toBeDefined();
    expect(derived.day?.tier).toBe("medium");
    expect(derived.days?.economic?.dailyCost).toBeLessThan(
      derived.days?.medium?.dailyCost ?? 0,
    );
    expect(derived.days?.medium?.dailyCost).toBeLessThan(
      derived.days?.premium?.dailyCost ?? 0,
    );
  });

  it("keeps a logged meal fixed across tier changes until the next local day", () => {
    const state = useStore.getState();
    try {
      useStore.setState({ logs: [], recentBySlot: {} });
      const meal = derive(complete, options).day?.meals[0];
      if (!meal) throw new Error("Expected a meal");
      useStore.getState().logPlannedMeal(meal);
      useStore.getState().swapSlot(meal.slot, meal.recipe.id);
      const { logs, recentBySlot } = useStore.getState();
      expect(recentBySlot).toEqual({});
      const date = logs[0]?.date;
      expect(date).toBeDefined();
      const refreshed = derive({ ...complete, region: "JP" }, { ...options, date, logs, dayNonce: 1 });
      for (const day of Object.values(refreshed.days ?? {})) {
        expect(day.meals.find((entry) => entry.slot === meal.slot)).toEqual(meal);
        expect(day.currency).toBe("JPY");
      }
      const tomorrow = derive({ ...complete, region: "JP" }, { ...options, date: "2099-01-01", logs });
      expect(tomorrow.day?.meals.find((entry) => entry.slot === meal.slot)?.recipe.region).toBe("JP");
    } finally {
      useStore.setState(state);
    }
  });

  it("rotates each tier away from its last recipes and keeps the new menu stable that day", () => {
    const saved = useStore.getState();
    const dayOne = "2026-11-23";
    const dayTwo = "2026-11-24";
    const draft = { ...complete, dailyBudget: undefined };
    try {
      useStore.setState({ rotateMealsDaily: true, mealRotation: null });
      const first = derive(draft, { ...options, date: dayOne });
      const recipes = Object.fromEntries(TIERS.map((tier) => [
        tier,
        Object.fromEntries(first.days?.[tier]?.meals.map(({ slot, recipe }) => [slot, recipe.id]) ?? []),
      ]));
      useStore.getState().rememberDailyMenus(dayOne, recipes);

      const previous = previousMenusForDate(useStore.getState(), dayTwo);
      const rotated = derive(draft, { ...options, date: dayTwo, previousMenus: previous });
      const newRecipes = Object.fromEntries(TIERS.map((tier) => [
        tier,
        Object.fromEntries(rotated.days?.[tier]?.meals.map(({ slot, recipe }) => [slot, recipe.id]) ?? []),
      ]));
      for (const tier of TIERS) {
        expect(rotated.days?.[tier]?.meals).toHaveLength(4);
        for (const { slot, recipe } of rotated.days?.[tier]?.meals ?? []) {
          expect(recipes[tier]?.[slot]).toBeDefined();
          expect(recipe.id).not.toBe(recipes[tier]?.[slot]);
        }
      }

      useStore.getState().rememberDailyMenus(dayTwo, newRecipes);
      expect(previousMenusForDate(useStore.getState(), dayTwo)).toBe(previous);
      expect(derive(draft, { ...options, date: dayTwo, previousMenus: previous }).days).toEqual(rotated.days);
      useStore.getState().setRotateMealsDaily(false);
      expect(previousMenusForDate(useStore.getState(), dayTwo)).toBeUndefined();
    } finally {
      useStore.setState(saved);
    }
  });

  it.each(TIERS)("selects the %s plan without a stated budget", (tier) => {
    const derived = derive({ ...complete, dailyBudget: undefined }, { ...options, tier });
    expect(derived.day).toBeDefined();
    expect(derived.day).toBe(derived.days?.[tier]);
    expect(derived.day?.tier).toBe(tier);
    expect(derived.day?.budgetAllowance).toBeUndefined();
  });

  it("reports when skipped dishes leave no plan available", () => {
    const derived = derive(complete, {
      ...options,
      excludedRecipeIds: recipesForCountry("PK").map(({ id }) => id),
    });
    expect(derived.day).toBeUndefined();
    expect(derived.mealProblem).toMatch(/Restore a skipped dish/);
  });

  it("still builds three distinct GB plans", () => {
    const derived = derive(
      { ...complete, region: "GB", dailyBudget: 8 },
      options,
    );
    expect(derived.region.symbol).toBe("£");
    expect(derived.days?.economic?.dailyCost).toBeLessThan(
      derived.days?.premium?.dailyCost ?? 0,
    );
    expect(derived.day?.meals.every((meal) => meal.cost > 0)).toBe(true);
  });
});

describe("onboarding completion", () => {
  const answers = {
    name: null,
    region: "PK",
    goal: "maintain",
    sex: "male",
    age: 30,
    height: 172,
    weight: 78,
    activity: "moderate",
    dietary: [],
    health: [],
  } satisfies AnswerMap;

  it("finishes after the health question without asking for a budget", () => {
    const { health, ...beforeHealth } = answers;
    expect(nextStep(beforeHealth, "PK")?.step.id).toBe("health");
    expect(nextStep({ ...beforeHealth, health }, "PK")).toBeUndefined();
    expect(buildDraft(answers, "PK").dailyBudget).toBeUndefined();
  });

  it("uses a saved budget for meal planning and keeps it out of the coach transcript", () => {
    const saved = { ...answers, budget: 600 };
    expect(askedSteps(saved, "PK").map(({ step }) => step.id)).not.toContain("budget");
    expect(buildDraft(saved, "PK").dailyBudget).toBe(600);
  });

  it("accepts confirmed scan measurements before the rest of onboarding is complete", () => {
    const early = { name: null, height: 172.5, weight: 78.2 };
    expect(nextStep(early, "PK")?.step.id).toBe("region");
    expect(askedSteps(early, "PK").map(({ step }) => step.id)).toEqual(["name"]);

    const saved = { ...answers, ...early };
    expect(nextStep(saved, "PK")).toBeUndefined();
    expect(buildDraft(saved, "PK")).toMatchObject({ heightCm: 172.5, weightKg: 78.2 });
  });
});
