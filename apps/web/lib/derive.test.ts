import { describe, expect, it } from "vitest";
import { recipesForCountry } from "@nutrifree/data";
import { derive } from "./derive";
import { STEPS, type Draft } from "./onboarding";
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
    expect(derived.mealProblem).toMatch(/Put a skipped meal back/);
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

describe("onboarding budget step", () => {
  it("asks for a daily budget after health in the region's pricing currency", () => {
    const budget = STEPS.find((step) => step.id === "budget");
    const healthIndex = STEPS.findIndex((step) => step.id === "health");
    const budgetIndex = STEPS.findIndex((step) => step.id === "budget");

    expect(budget).toBeDefined();
    expect(budgetIndex).toBeGreaterThan(healthIndex);
    expect(budget?.note?.(complete)).toMatch(/Rs/);
    expect(budget?.note?.({ ...complete, region: "GB" })).toContain("£");
  });
});
