import type { Recipe } from "@nutrifree/engine";
import { ALL_RECIPES } from "./pool";

/**
 * Searching the recipe pool, so a dish the planner served can be logged.
 *
 * This lives beside the pool rather than in the API because the client needs
 * the same search offline, and because the pool itself is the only thing that
 * knows what dishes exist. Same shape as `searchFoods` next door: no I/O, no
 * index, deterministic.
 */
export interface RecipeSearchOptions {
  /** Prefer dishes priced for this region; others still match, ranked below. */
  region?: string;
  limit?: number;
}

/**
 * A serving's weight, summed from the ingredients.
 *
 * Recipes carry nutrition per serving while the food table is per 100 g, so a
 * recipe cannot simply become a `foods` row. This is what lets the client show
 * "about 320 g" next to a portion — a sum of what goes in, not a conversion.
 */
export function recipeServingGrams(recipe: Recipe): number {
  return Math.round(
    recipe.ingredients.reduce((total, item) => total + item.grams, 0),
  );
}

function scoreOf(recipe: Recipe, query: string): number {
  const haystack = [recipe.name, recipe.cuisine].map((s) => s.toLowerCase());
  let score = 0;
  for (const text of haystack) {
    if (text === query) score = Math.max(score, 100);
    else if (text.startsWith(query)) score = Math.max(score, 80);
    else if (text.includes(query)) score = Math.max(score, 60);
    // A word inside the name: "paratha" finding "Anda paratha", which is how
    // people search for a dish they were served.
    else if (text.split(/[\s,/-]+/).some((word) => word.startsWith(query))) {
      score = Math.max(score, 70);
    }
  }
  return score;
}

export function searchRecipes(
  query: string,
  options: RecipeSearchOptions = {},
): Recipe[] {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return [];
  const limit = options.limit ?? 12;

  const scored: { recipe: Recipe; score: number }[] = [];
  for (const recipe of ALL_RECIPES) {
    const score = scoreOf(recipe, q);
    if (score === 0) continue;
    // Region is a tie-breaker, never a filter: a dish is still the dish, and
    // hiding it because the user moved country would be worse than showing a
    // price quoted elsewhere.
    const regionBonus = options.region && recipe.region === options.region ? 10 : 0;
    scored.push({ recipe, score: score + regionBonus });
  }

  return scored
    .sort(
      (a, b) => b.score - a.score || a.recipe.name.localeCompare(b.recipe.name),
    )
    .slice(0, limit)
    .map((s) => s.recipe);
}
