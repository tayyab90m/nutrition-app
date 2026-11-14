import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WeighIn } from "@nutrifree/db";
import { NotFoundError } from "../../utils/errors";

const weighInBodySchema = z.object({
  weightKg: z.number().min(25).max(400),
  /** Calendar day, not a timestamp: one weigh-in per day. */
  measuredOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .optional(),
});

const listQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(365).default(90),
});

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function toPublicWeighIn(row: WeighIn) {
  return {
    id: row.id,
    weightKg: row.weightKg,
    measuredOn: row.measuredOn.toISOString().slice(0, 10),
    createdAt: row.createdAt.toISOString(),
  };
}

export default async function weighInsRoutes(fastify: FastifyInstance) {
  fastify.post(
    "/",
    { preHandler: [fastify.authenticate, fastify.idempotent] },
    async (request, reply) => {
      const body = weighInBodySchema.parse(request.body);
      const userId = request.auth!.userId;
      const measuredOn = new Date(`${body.measuredOn ?? today()}T00:00:00.000Z`);

      // One row per day. A correction on the same day replaces the figure
      // rather than adding a second one, and an offline retry is a no-op.
      const row = await fastify.prisma.weighIn.upsert({
        where: { userId_measuredOn: { userId, measuredOn } },
        create: { userId, measuredOn, weightKg: body.weightKg },
        update: { weightKg: body.weightKg },
      });

      // The weigh-in is also the user's current weight, which every number
      // downstream depends on — so the profile follows it.
      await fastify.prisma.profile.updateMany({
        where: { userId },
        data: { weightKg: body.weightKg },
      });

      return reply.code(201).send({ weighIn: toPublicWeighIn(row) });
    },
  );

  fastify.get(
    "/",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const query = listQuerySchema.parse(request.query ?? {});
      const rows = await fastify.prisma.weighIn.findMany({
        where: { userId: request.auth!.userId },
        orderBy: { measuredOn: "desc" },
        take: query.limit,
      });
      return reply.send({ weighIns: rows.map(toPublicWeighIn) });
    },
  );

  fastify.delete(
    "/:id",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const deleted = await fastify.prisma.weighIn.deleteMany({
        where: { id, userId: request.auth!.userId },
      });
      if (deleted.count === 0) {
        throw new NotFoundError("Weigh-in not found", "not-found");
      }
      return reply.send({ ok: true });
    },
  );
}
