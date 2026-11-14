import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { MEDICAL_DISCLAIMER } from "@nutrifree/engine";
import { buildTargetsService, toPublicTarget } from "./targets.service";

const computeQuerySchema = z.object({
  /** `false` answers with the numbers without appending a history row. */
  persist: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
});

const adaptBodySchema = z.object({
  weeks: z.number().int().min(1).max(12).default(4),
});

const historyQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export default async function targetsRoutes(fastify: FastifyInstance) {
  const targets = buildTargetsService(fastify);
  const authenticated = { preHandler: [fastify.authenticate] };

  fastify.post(
    "/compute",
    {
      preHandler: [
        fastify.authenticate,
        fastify.idempotent,
        // Computing is cheap but it appends history; a stuck client should not
        // be able to write a thousand rows a minute.
        fastify.identityRateLimit(30, 60),
      ],
    },
    async (request, reply) => {
      const query = computeQuerySchema.parse(request.query ?? {});
      const result = await targets.compute(request.auth!.userId, {
        persist: query.persist,
      });
      return reply.send({
        targets: result.targets,
        safety: result.safety,
        targetId: result.stored?.id ?? null,
        disclaimer: MEDICAL_DISCLAIMER,
      });
    },
  );

  fastify.post(
    "/adapt",
    { preHandler: [fastify.authenticate, fastify.idempotent] },
    async (request, reply) => {
      const body = adaptBodySchema.parse(request.body ?? {});
      const result = await targets.adapt(request.auth!.userId, body.weeks);
      return reply.send({
        targets: result.targets,
        adjustment: result.adjustment,
        targetId: result.stored.id,
        disclaimer: MEDICAL_DISCLAIMER,
      });
    },
  );

  fastify.get("/latest", authenticated, async (request, reply) => {
    const row = await targets.latest(request.auth!.userId);
    return reply.send({ target: row ? toPublicTarget(row) : null });
  });

  fastify.get("/", authenticated, async (request, reply) => {
    const query = historyQuerySchema.parse(request.query ?? {});
    const rows = await targets.history(request.auth!.userId, query.limit);
    return reply.send({ targets: rows.map(toPublicTarget) });
  });
}
