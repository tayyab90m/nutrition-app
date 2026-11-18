import type { DietaryRules, MealSlot, Tier } from "./types";

export type Aisle =
  | "produce"
  | "grains"
  | "protein"
  | "dairy"
  | "pantry"
  | "frozen"
  | "spices";

export interface Ingredient {
  name: string;
  /** Grams (or ml for liquids) for one serving of the recipe. */
  grams: number;
  aisle: Aisle;
  /**
   * How this thing is counted, when people count it rather than weigh it.
   * Nobody buys 225 g of egg; they buy four eggs. `grams` stays the source of
   * truth for nutrition and cost, and this only changes how an amount reads.
   */
  unit?: { label: string; grams: number };
}

/**
 * An ingredient amount as a person would say it: "4 eggs", "3 slices of
 * wholemeal bread", or plain grams for anything genuinely weighed.
 *
 * Counts round to whole units and never below one, because half an egg is not
 * a shopping instruction. The nutrition is unaffected — that comes from
 * `grams` and the serving count.
 */
export function formatIngredientAmount(
  ingredient: Ingredient,
  servings = 1,
): string {
  const grams = ingredient.grams * servings;
  if (!ingredient.unit) return `${Math.round(grams)} g`;

  const count = Math.max(1, Math.round(grams / ingredient.unit.grams));
  const label =
    count === 1 ? ingredient.unit.label : pluralise(ingredient.unit.label);
  return `${count} ${label}`;
}

function pluralise(word: string): string {
  if (word.endsWith("s")) return word;
  if (/(ch|sh|x|z)$/.test(word)) return `${word}es`;
  return `${word}s`;
}

export interface NutritionPerServing {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

/**
 * A recipe in the solver pool. Nutrient values are per serving, derived from
 * per-100 g source data at import time (AGENTS.md: storage is per 100 g).
 */
export interface Recipe {
  id: string;
  name: string;
  /** Meal slots this dish works in. */
  slots: MealSlot[];
  /** The tier this dish belongs to; higher tiers may also use lower-tier dishes. */
  tier: Tier;
  /** ISO 3166-1 alpha-2 region code the costs are quoted for. */
  region: string;
  cuisine: string;
  perServing: NutritionPerServing;
  /** Cost of one serving in `currency` (see `region`). */
  costPerServing: number;
  currency: string;
  vegetarian: boolean;
  vegan: boolean;
  halal: boolean;
  /** Allergen tags, matched case-insensitively against the user's allergies. */
  allergens: string[];
  ingredients: Ingredient[];
  /** Short method, 1–4 steps. */
  method: string[];
  minServings: number;
  maxServings: number;
}

const TIER_RANK: Record<Tier, number> = {
  economic: 0,
  medium: 1,
  premium: 2,
};

/** A tier may use its own dishes and anything cheaper. */
export function tierAllows(tier: Tier, recipeTier: Tier): boolean {
  return TIER_RANK[recipeTier] <= TIER_RANK[tier];
}

export function tierRank(tier: Tier): number {
  return TIER_RANK[tier];
}

export function matchesDietary(
  recipe: Recipe,
  rules: DietaryRules | undefined,
): boolean {
  if (!rules) return true;
  if (rules.excludedRecipeIds?.includes(recipe.id)) return false;
  if (rules.vegan && !recipe.vegan) return false;
  if (rules.vegetarian && !recipe.vegetarian) return false;
  if (rules.halal && !recipe.halal) return false;
  const allergies = rules.allergies ?? [];
  if (allergies.length > 0) {
    const tags = recipe.allergens.map((a) => a.toLowerCase());
    if (allergies.some((a) => tags.includes(a.toLowerCase()))) return false;
  }
  return true;
}
