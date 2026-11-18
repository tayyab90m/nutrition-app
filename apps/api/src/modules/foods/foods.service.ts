import type { FastifyInstance } from "fastify";
import { NUTRIENT } from "@nutrifree/db";
import {
  recipeById,
  recipeServingGrams,
  searchRecipes,
} from "@nutrifree/data";
import type { Recipe } from "@nutrifree/engine";
import { NotFoundError } from "../../utils/errors";

export interface PublicFood {
  id: string;
  name: string;
  aliases: string[];
  source: string;
  brand: string | null;
  barcode: string | null;
  per100g: { kcal: number; proteinG: number; fatG: number; carbsG: number };
  portions: { label: string; grams: number }[];
}

interface FoodRow {
  id: string;
  canonicalName: string;
  aliases: string[];
  source: string;
  brand: string | null;
  barcode: string | null;
  nutrients: { nutrientId: number; amountPer100g: number }[];
  portions: { label: string; grams: number }[];
}

const INCLUDE = {
  nutrients: { select: { nutrientId: true, amountPer100g: true } },
  portions: { select: { label: true, grams: true }, orderBy: { grams: "asc" } },
} as const;

/** Amounts are stored per 100 g against USDA nutrient ids (AGENTS.md). */
function toPublicFood(row: FoodRow): PublicFood {
  const amount = (nutrientId: number) =>
    row.nutrients.find((n) => n.nutrientId === nutrientId)?.amountPer100g ?? 0;

  return {
    id: row.id,
    name: row.canonicalName,
    aliases: row.aliases,
    source: row.source,
    brand: row.brand,
    barcode: row.barcode,
    per100g: {
      kcal: amount(NUTRIENT.kcal),
      proteinG: amount(NUTRIENT.proteinG),
      fatG: amount(NUTRIENT.fatG),
      carbsG: amount(NUTRIENT.carbsG),
    },
    portions: row.portions.map((portion) => ({
      label: portion.label,
      grams: portion.grams,
    })),
  };
}

/**
 * A dish from the recipe pool, shaped for search results.
 *
 * Deliberately a different shape from `PublicFood`: a recipe's nutrition is
 * per *serving*, not per 100 g, so flattening the two into one list would
 * invite a client to divide by 100 and be silently wrong. `servingGrams` is
 * there so a portion can still be shown as a weight.
 */
export interface PublicRecipe {
  id: string;
  name: string;
  kind: "recipe";
  cuisine: string;
  region: string;
  tier: string;
  slots: string[];
  perServing: Recipe["perServing"];
  servingGrams: number;
  costPerServing: number;
  currency: string;
  vegetarian: boolean;
  vegan: boolean;
  halal: boolean;
  allergens: string[];
}

export function toPublicRecipe(recipe: Recipe): PublicRecipe {
  return {
    id: recipe.id,
    name: recipe.name,
    kind: "recipe",
    cuisine: recipe.cuisine,
    region: recipe.region,
    tier: recipe.tier,
    slots: recipe.slots,
    perServing: recipe.perServing,
    servingGrams: recipeServingGrams(recipe),
    costPerServing: recipe.costPerServing,
    currency: recipe.currency,
    vegetarian: recipe.vegetarian,
    vegan: recipe.vegan,
    halal: recipe.halal,
    allergens: recipe.allergens,
  };
}

export function buildFoodsService(fastify: FastifyInstance) {
  const { prisma } = fastify;

  /**
   * Trigram search over the canonical name and the aliases together.
   * pg_trgm gets "chiken" to "Chicken breast, cooked" without a separate
   * search service; the GIN index is created by the first migration.
   */
  async function search(query: string, limit: number): Promise<PublicFood[]> {
    const term = query.trim();
    if (term.length === 0) return [];

    // Word similarity, not whole-string similarity: the query is compared
    // against the best-matching run of words in the name, so "chiken" scores
    // 0.5 against "Chicken breast, cooked" where plain `similarity` scores
    // 0.22 and finds nothing.
    //
    // `<%` comes first because it is the form the GIN index can serve, but its
    // threshold is 0.6 by default, which a six-letter typo does not clear. The
    // explicit `>= 0.4` is the one that actually catches those; it means a
    // sequential scan, which is fine over a seed table and is the thing to
    // revisit when the USDA import makes this table large.
    //
    // Ranking scores the aliases as well as the name and takes the better of
    // the two. Aliases are where the local names live — "daal", "khajoor",
    // "anda" — so scoring the canonical name alone ranked "Lentils, cooked"
    // *below* "Dates" and "Dark chocolate" for the query "daal": those score
    // 0.4 on stray shared letters, while lentils scores 0 on its name and a
    // perfect 1 on an alias the ORDER BY never looked at. For a product whose
    // first launch region is Pakistan, that is the search being wrong in the
    // language its users actually type.
    //
    // The alias floor is 0.5 rather than the names' 0.4, measured against the
    // seed table: "saalan" scores 0.43 on spinach's "saag" and means curry,
    // while the typos worth keeping sit above — "khajur"/khajoor 0.57,
    // "dodh"/doodh 0.57, "palk"/palak 0.60. Dropping the clause entirely and
    // leaning on `<%` would raise the bar to 0.6 and lose those three, so a
    // floor it is; 0.5 is the gap between the noise and the real misspellings.
    const matches = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM foods
      WHERE ${term} <% "canonicalName"
         OR word_similarity(${term}, "canonicalName") >= 0.4
         OR "canonicalName" ILIKE ${"%" + term + "%"}
         OR EXISTS (
              SELECT 1 FROM unnest(aliases) AS alias
              WHERE alias ILIKE ${"%" + term + "%"}
                 OR ${term} <% alias
                 OR word_similarity(${term}, alias) >= 0.5
            )
      ORDER BY
        GREATEST(
          word_similarity(${term}, "canonicalName"),
          COALESCE(
            (SELECT MAX(word_similarity(${term}, alias))
             FROM unnest(aliases) AS alias),
            0
          )
        ) DESC,
        "canonicalName" ASC
      LIMIT ${limit}
    `;

    if (matches.length === 0) return [];
    const ids = matches.map((row) => row.id);
    const rows = await prisma.food.findMany({
      where: { id: { in: ids } },
      include: INCLUDE,
    });
    // Keep the ranking the query produced.
    const byRowId = new Map(rows.map((row) => [row.id, row]));
    return ids
      .map((id) => byRowId.get(id))
      .filter((row): row is (typeof rows)[number] => row !== undefined)
      .map(toPublicFood);
  }

  async function byId(id: string): Promise<PublicFood> {
    const row = await prisma.food.findUnique({ where: { id }, include: INCLUDE });
    if (!row) throw new NotFoundError("Food not found", "not-found");
    return toPublicFood(row);
  }

  async function byBarcode(barcode: string): Promise<PublicFood> {
    const row = await prisma.food.findUnique({
      where: { barcode },
      include: INCLUDE,
    });
    if (!row) throw new NotFoundError("No food with that barcode", "not-found");
    return toPublicFood(row);
  }

  /**
   * The recipe pool, searched in memory. It comes from `@nutrifree/data`, the
   * same 51 dishes the solver plans from and the client already holds — so a
   * meal the planner served can be found and logged, which it could not be
   * before.
   */
  function searchRecipePool(
    query: string,
    options: { region?: string; limit: number },
  ): PublicRecipe[] {
    return searchRecipes(query, options).map(toPublicRecipe);
  }

  function recipe(id: string): PublicRecipe {
    const found = recipeById(id);
    if (!found) throw new NotFoundError("Recipe not found", "not-found");
    return toPublicRecipe(found);
  }

  return { search, byId, byBarcode, searchRecipePool, recipe };
}
