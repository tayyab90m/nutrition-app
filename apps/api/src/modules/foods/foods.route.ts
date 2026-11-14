import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { buildFoodsService } from "./foods.service";

const searchQuerySchema = z.object({
  q: z.string().min(1).max(128),
  limit: z.coerce.number().int().positive().max(50).default(12),
  /** Ranks this region's dishes first. Never hides the others. */
  region: z.string().length(2).optional(),
  /** "foods", "recipes", or both (the default). */
  kind: z.enum(["foods", "recipes", "all"]).default("all"),
});

export default async function foodsRoutes(fastify: FastifyInstance) {
  const foods = buildFoodsService(fastify);

  // The food table is public data (USDA public domain, Open Food Facts ODbL),
  // so search does not need an account — but it is still rate limited.
  fastify.get(
    "/search",
    { preHandler: [fastify.optionalAuth, fastify.identityRateLimit(60, 60)] },
    async (request, reply) => {
      const query = searchQuerySchema.parse(request.query ?? {});

      // Ingredients and dishes are answered side by side but kept apart:
      // foods are per 100 g, recipes per serving, and merging them would
      // invite a client to treat one as the other.
      const wantFoods = query.kind !== "recipes";
      const wantRecipes = query.kind !== "foods";

      const [foodResults, recipeResults] = await Promise.all([
        wantFoods ? foods.search(query.q, query.limit) : Promise.resolve([]),
        wantRecipes
          ? Promise.resolve(
              foods.searchRecipePool(query.q, {
                limit: query.limit,
                ...(query.region ? { region: query.region } : {}),
              }),
            )
          : Promise.resolve([]),
      ]);

      return reply.send({ foods: foodResults, recipes: recipeResults });
    },
  );

  fastify.get("/barcode/:ean", async (request, reply) => {
    const { ean } = request.params as { ean: string };
    return reply.send({ food: await foods.byBarcode(ean) });
  });

  fastify.get("/recipes/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send({ recipe: foods.recipe(id) });
  });

  fastify.get("/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send({ food: await foods.byId(id) });
  });
}
