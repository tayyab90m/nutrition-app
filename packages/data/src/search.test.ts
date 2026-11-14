import { describe, expect, it } from "vitest";
import { ALL_RECIPES } from "./pool";
import { recipeServingGrams, searchRecipes } from "./search";

describe("searchRecipes", () => {
  it("finds a dish by a word inside its name", () => {
    // The gap this closes: the planner serves "Anda paratha", and the user
    // types the word they know.
    const hits = searchRecipes("paratha");

    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((r) => r.name.toLowerCase().includes("paratha"))).toBe(true);
  });

  it("finds the dishes the earlier searches missed", () => {
    for (const [query, expected] of [
      ["lassi", "Namkeen lassi"],
      ["paratha", "Anda paratha"],
      ["karahi", "Chicken karahi with roti"],
      ["pulao", "Chicken thigh pulao"],
    ] as const) {
      const names = searchRecipes(query).map((r) => r.name);
      expect(names, `query: ${query}`).toContain(expected);
    }
  });

  it("ranks an exact name above a partial one", () => {
    const exact = ALL_RECIPES.find((r) => r.name === "Namkeen lassi");
    expect(exact).toBeDefined();
    expect(searchRecipes("namkeen lassi")[0]?.id).toBe(exact?.id);
  });

  it("prefers the user's region without hiding other regions", () => {
    const gb = searchRecipes("porridge", { region: "GB" });
    const anywhere = searchRecipes("porridge");

    // Same dishes either way; region only changes the order.
    expect(new Set(gb.map((r) => r.id))).toEqual(
      new Set(anywhere.map((r) => r.id)),
    );
    if (gb.length > 0) expect(gb[0]?.region).toBe("GB");
  });

  it("returns nothing for an empty query rather than everything", () => {
    expect(searchRecipes("")).toEqual([]);
    expect(searchRecipes("   ")).toEqual([]);
  });

  it("honours the limit", () => {
    expect(searchRecipes("chicken", { limit: 2 }).length).toBeLessThanOrEqual(2);
  });

  it("is deterministic", () => {
    expect(searchRecipes("daal").map((r) => r.id)).toEqual(
      searchRecipes("daal").map((r) => r.id),
    );
  });
});

describe("recipeServingGrams", () => {
  it("sums the ingredients of a serving", () => {
    const recipe = ALL_RECIPES.find((r) => r.id === "pk-lassi");
    expect(recipe).toBeDefined();

    const expected = recipe!.ingredients.reduce((t, i) => t + i.grams, 0);
    expect(recipeServingGrams(recipe!)).toBe(Math.round(expected));
  });

  it("gives every seeded recipe a plausible serving weight", () => {
    for (const recipe of ALL_RECIPES) {
      const grams = recipeServingGrams(recipe);
      expect(grams, recipe.name).toBeGreaterThan(0);
      // A serving of food, not a crumb and not a bucket.
      expect(grams, recipe.name).toBeLessThan(2000);
    }
  });
});
