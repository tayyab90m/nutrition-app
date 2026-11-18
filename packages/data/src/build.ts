import type { Aisle, MealSlot, Recipe, Tier } from "@nutrifree/engine";

/** Compact authoring shape, expanded into a full `Recipe` by `buildRecipes`. */
export interface RecipeSpec {
  id: string;
  name: string;
  slots: MealSlot[];
  tier: Tier;
  /** Per serving. */
  kcal: number;
  p: number;
  f: number;
  c: number;
  /** Cost of one serving in the region's currency. */
  cost: number;
  vegetarian?: boolean;
  vegan?: boolean;
  /** Defaults to true; set false for pork, alcohol or non-halal meat. */
  halal?: boolean;
  allergens?: string[];
  /**
   * [name, grams for one serving, aisle, how it is counted].
   * The fourth entry is for things people count rather than weigh — eggs,
   * slices, bananas — and is the grams of one of them.
   */
  ing: (
    | [string, number, Aisle]
    | [string, number, Aisle, { label: string; grams: number }]
  )[];
  method: string[];
  minServings?: number;
  maxServings?: number;
}

export function buildRecipes(
  context: { region: string; currency: string; cuisine: string },
  specs: RecipeSpec[],
): Recipe[] {
  return specs.map((spec) => {
    const vegan = spec.vegan ?? false;
    return {
      id: spec.id,
      name: spec.name,
      slots: spec.slots,
      tier: spec.tier,
      region: context.region,
      cuisine: context.cuisine,
      perServing: {
        kcal: spec.kcal,
        proteinG: spec.p,
        fatG: spec.f,
        carbsG: spec.c,
      },
      costPerServing: spec.cost,
      currency: context.currency,
      vegetarian: vegan || (spec.vegetarian ?? false),
      vegan,
      halal: spec.halal ?? true,
      allergens: spec.allergens ?? [],
      ingredients: spec.ing.map(([name, grams, aisle, unit]) => ({
        name,
        grams,
        aisle,
        ...(unit ? { unit } : {}),
      })),
      method: spec.method,
      minServings: spec.minServings ?? 0.5,
      maxServings: spec.maxServings ?? 2.5,
    };
  });
}
