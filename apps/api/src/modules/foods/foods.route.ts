import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { buildFoodsService } from "./foods.service";

const searchQuerySchema = z.object({
  q: z.string().min(1).max(128),
  limit: z.coerce.number().int().positive().max(50).default(12),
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
      return reply.send({ foods: await foods.search(query.q, query.limit) });
    },
  );

  fastify.get("/barcode/:ean", async (request, reply) => {
    const { ean } = request.params as { ean: string };
    return reply.send({ food: await foods.byBarcode(ean) });
  });

  fastify.get("/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    return reply.send({ food: await foods.byId(id) });
  });
}
