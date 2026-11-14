/**
 * Seed the shared food table from `@nutrifree/data`, so the API serves the
 * same foods the client already knows offline.
 *
 * The recipe pool is deliberately *not* copied into the database: the API
 * imports `ALL_RECIPES` from `@nutrifree/data` exactly as the client does, so
 * there is only one pool and it cannot drift. What lives in Postgres is the
 * per-100 g food table, which is what the USDA / Open Food Facts import will
 * grow into.
 */
import { SEED_FOODS, ALL_RECIPES } from "@nutrifree/data";
import { loadEnv, requireDatabaseUrl } from "../scripts/load-env";
import { NUTRIENT, PrismaClient } from "../src/index";

loadEnv();
requireDatabaseUrl();

const prisma = new PrismaClient();

async function main() {
  for (const item of SEED_FOODS) {
    await prisma.food.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        canonicalName: item.name,
        source: item.source,
        aliases: item.aliases,
        countryCodes: ["PK", "GB"],
        verified: item.source === "usda",
      },
      update: {
        canonicalName: item.name,
        source: item.source,
        aliases: item.aliases,
      },
    });

    for (const [key, nutrientId] of Object.entries(NUTRIENT)) {
      const amount = item.per100g[key as keyof typeof item.per100g];
      await prisma.foodNutrient.upsert({
        where: { foodId_nutrientId: { foodId: item.id, nutrientId } },
        create: { foodId: item.id, nutrientId, amountPer100g: amount },
        update: { amountPer100g: amount },
      });
    }

    for (const portion of item.portions) {
      await prisma.foodPortion.upsert({
        where: { foodId_label: { foodId: item.id, label: portion.label } },
        create: { foodId: item.id, label: portion.label, grams: portion.grams },
        update: { grams: portion.grams },
      });
    }
  }

  const foods = await prisma.food.count();
  const nutrients = await prisma.foodNutrient.count();
  const portions = await prisma.foodPortion.count();
  console.log(
    `seeded ${foods} foods, ${nutrients} nutrient rows, ${portions} portions; ` +
      `${ALL_RECIPES.length} recipes are served from @nutrifree/data, not the DB`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
