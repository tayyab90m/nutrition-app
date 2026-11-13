import type { Recipe } from "@nutrifree/engine";
import { GB_RECIPES } from "./gb.js";
import { PK_RECIPES } from "./pk.js";

export * from "./build.js";
export * from "./regions.js";
export * from "./foods.js";
export { PK_RECIPES } from "./pk.js";
export { GB_RECIPES } from "./gb.js";

/** Every seeded recipe, across every launch region. */
export const ALL_RECIPES: Recipe[] = [...PK_RECIPES, ...GB_RECIPES];

export function recipesForRegion(region: string): Recipe[] {
  return ALL_RECIPES.filter((r) => r.region === region);
}

export function recipeById(id: string): Recipe | undefined {
  return ALL_RECIPES.find((r) => r.id === id);
}
