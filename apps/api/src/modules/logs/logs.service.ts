import type { FastifyInstance } from "fastify";
import type { FoodLog } from "@nutrifree/db";
import { NUTRIENT } from "@nutrifree/db";
import { recipeById, recipeServingGrams } from "@nutrifree/data";
import { BadRequestError, NotFoundError } from "../../utils/errors";
import type { LogBody, LogQuery } from "./logs.schema";

/**
 * Food logs are the one place the API does arithmetic, and it is unit
 * conversion rather than nutrition: grams ÷ 100 × the stored per-100 g amount.
 * Nothing here decides a target or a macro split.
 */
export function buildLogsService(fastify: FastifyInstance) {
  const { prisma } = fastify;

  async function create(userId: string, body: LogBody) {
    // A dish from the pool. Its nutrition is already per serving, so this
    // scales by servings rather than by grams — the weight is recorded too,
    // summed from the ingredients, so the row reads like any other.
    if (body.recipeId) {
      const recipe = recipeById(body.recipeId);
      if (!recipe) throw new NotFoundError("Recipe not found", "not-found");

      const servings = body.servings ?? 1;
      const round1 = (value: number) => Math.round(value * 10) / 10;

      return prisma.foodLog.create({
        data: {
          userId,
          name: recipe.name,
          grams: Math.round(recipeServingGrams(recipe) * servings),
          kcal: Math.round(recipe.perServing.kcal * servings),
          proteinG: round1(recipe.perServing.proteinG * servings),
          fatG: round1(recipe.perServing.fatG * servings),
          carbsG: round1(recipe.perServing.carbsG * servings),
          ...(body.slot ? { slot: body.slot } : {}),
          source: "recipe",
          ...(body.loggedAt ? { loggedAt: new Date(body.loggedAt) } : {}),
        },
      });
    }

    if (body.foodId) {
      const food = await prisma.food.findUnique({
        where: { id: body.foodId },
        include: {
          nutrients: { select: { nutrientId: true, amountPer100g: true } },
          portions: { select: { label: true, grams: true } },
        },
      });
      if (!food) throw new NotFoundError("Food not found", "not-found");

      const grams =
        body.grams ??
        food.portions.find((p) => p.label === body.portion)?.grams;
      if (grams === undefined) {
        throw new BadRequestError(
          body.portion
            ? `This food has no "${body.portion}" portion`
            : "Provide grams or a portion label",
          "no-amount",
        );
      }

      const per100g = (nutrientId: number) =>
        food.nutrients.find((n) => n.nutrientId === nutrientId)?.amountPer100g ?? 0;
      const factor = grams / 100;
      const round1 = (value: number) => Math.round(value * 10) / 10;

      return prisma.foodLog.create({
        data: {
          userId,
          foodId: food.id,
          name: food.canonicalName,
          grams,
          kcal: Math.round(per100g(NUTRIENT.kcal) * factor),
          proteinG: round1(per100g(NUTRIENT.proteinG) * factor),
          fatG: round1(per100g(NUTRIENT.fatG) * factor),
          carbsG: round1(per100g(NUTRIENT.carbsG) * factor),
          ...(body.slot ? { slot: body.slot } : {}),
          source: body.source,
          ...(body.loggedAt ? { loggedAt: new Date(body.loggedAt) } : {}),
        },
      });
    }

    // Free-text entry: the client already knows the numbers (its own offline
    // copy of the seed table), so they are taken as given and marked as such.
    if (
      body.name === undefined ||
      body.kcal === undefined ||
      body.proteinG === undefined ||
      body.fatG === undefined ||
      body.carbsG === undefined ||
      body.grams === undefined
    ) {
      throw new BadRequestError(
        "Either a foodId, or a name with grams and kcal/protein/fat/carbs",
        "incomplete-log",
      );
    }

    return prisma.foodLog.create({
      data: {
        userId,
        name: body.name,
        grams: body.grams,
        kcal: body.kcal,
        proteinG: body.proteinG,
        fatG: body.fatG,
        carbsG: body.carbsG,
        ...(body.slot ? { slot: body.slot } : {}),
        source: body.source,
        ...(body.loggedAt ? { loggedAt: new Date(body.loggedAt) } : {}),
      },
    });
  }

  async function list(userId: string, query: LogQuery) {
    const where = {
      userId,
      ...(query.from || query.to
        ? {
            loggedAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.foodLog.findMany({
        where,
        orderBy: { loggedAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      prisma.foodLog.count({ where }),
    ]);

    const totals = rows.reduce(
      (acc, row) => ({
        kcal: acc.kcal + row.kcal,
        proteinG: Math.round((acc.proteinG + row.proteinG) * 10) / 10,
        fatG: Math.round((acc.fatG + row.fatG) * 10) / 10,
        carbsG: Math.round((acc.carbsG + row.carbsG) * 10) / 10,
      }),
      { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 },
    );

    return { rows, total, totals };
  }

  /** Scoped by userId: deleting someone else's log is a 404, not a 403 leak. */
  async function remove(userId: string, id: string) {
    const deleted = await prisma.foodLog.deleteMany({ where: { id, userId } });
    if (deleted.count === 0) {
      throw new NotFoundError("Log not found", "not-found");
    }
  }

  return { create, list, remove };
}

export function toPublicLog(row: FoodLog) {
  return {
    id: row.id,
    foodId: row.foodId,
    name: row.name,
    grams: row.grams,
    kcal: row.kcal,
    proteinG: row.proteinG,
    fatG: row.fatG,
    carbsG: row.carbsG,
    slot: row.slot,
    source: row.source,
    loggedAt: row.loggedAt.toISOString(),
  };
}
