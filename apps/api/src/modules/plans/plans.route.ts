import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { buildPlansService, toPublicPlan } from "./plans.service";

const generateQuerySchema = z.object({
  /** Omit the tier to get all three, which is what the plan screen shows. */
  tier: z.enum(["economic", "medium", "premium"]).optional(),
  seed: z.string().min(1).max(128).optional(),
});

const swapBodySchema = z.object({
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
});

const listQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(12),
});

export default async function plansRoutes(fastify: FastifyInstance) {
  const plans = buildPlansService(fastify);
  const authenticated = { preHandler: [fastify.authenticate] };

  fastify.post(
    "/generate",
    {
      preHandler: [
        fastify.authenticate,
        fastify.idempotent,
        // Solving three tiers is the most expensive thing this API does.
        fastify.identityRateLimit(20, 60),
      ],
    },
    async (request, reply) => {
      const query = generateQuerySchema.parse(request.query ?? {});
      const result = await plans.generate(request.auth!.userId, query);
      return reply.code(201).send({
        plans: result.plans.map(toPublicPlan),
        country: result.country,
      });
    },
  );

  fastify.get("/", authenticated, async (request, reply) => {
    const query = listQuerySchema.parse(request.query ?? {});
    const rows = await plans.list(request.auth!.userId, query.limit);
    return reply.send({ plans: rows.map(toPublicPlan) });
  });

  fastify.get("/:id", authenticated, async (request, reply) => {
    const { id } = request.params as { id: string };
    const row = await plans.get(request.auth!.userId, id);
    return reply.send({ plan: toPublicPlan(row) });
  });

  fastify.post(
    "/:id/swap",
    { preHandler: [fastify.authenticate, fastify.idempotent] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = swapBodySchema.parse(request.body);
      const row = await plans.swap(request.auth!.userId, id, body.slot);
      return reply.send({ plan: toPublicPlan(row) });
    },
  );
}
