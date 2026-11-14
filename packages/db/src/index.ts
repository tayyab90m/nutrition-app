/**
 * `@nutrifree/db` — Prisma schema, migrations and the generated client.
 *
 * Run `pnpm --filter @nutrifree/db build` (prisma generate) before typechecking
 * anything that imports this package; the client is generated into
 * `packages/db/generated/client`, which is not committed.
 */
export * from "../generated/client";
export { PrismaClient, Prisma } from "../generated/client";

/** USDA FoodData Central nutrient ids. These are the keys in `food_nutrients`. */
export const NUTRIENT = {
  kcal: 1008,
  proteinG: 1003,
  fatG: 1004,
  carbsG: 1005,
} as const;

export type NutrientKey = keyof typeof NUTRIENT;
