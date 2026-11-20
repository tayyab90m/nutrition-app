import type { Recipe } from "@nutrifree/engine";
import { GB_EXTRAS } from "./gb-extras";
import { JP_RECIPES } from "./jp";
import { PK_EXTRAS } from "./pk-extras";
import { SA_RECIPES } from "./sa";
import { GB_RECIPES } from "./gb";
import { PK_RECIPES } from "./pk";

/** Every seeded recipe, across every launch region. */
export const ALL_RECIPES: Recipe[] = [
  ...PK_RECIPES,
  ...PK_EXTRAS,
  ...GB_RECIPES,
  ...GB_EXTRAS,
  ...SA_RECIPES,
  ...JP_RECIPES,
];

export function recipesForRegion(region: string): Recipe[] {
  return ALL_RECIPES.filter((r) => r.region === region);
}

export function recipeById(id: string): Recipe | undefined {
  return ALL_RECIPES.find((r) => r.id === id);
}
