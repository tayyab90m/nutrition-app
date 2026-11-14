import type { FastifyInstance } from "fastify";
import { buildPaginationMeta } from "../../utils/pagination";
import { buildLogsService, toPublicLog } from "./logs.service";
import { logBodySchema, logQuerySchema } from "./logs.schema";

export default async function logsRoutes(fastify: FastifyInstance) {
  const logs = buildLogsService(fastify);

  fastify.post(
    "/",
    { preHandler: [fastify.authenticate, fastify.idempotent] },
    async (request, reply) => {
      const body = logBodySchema.parse(request.body);
      const row = await logs.create(request.auth!.userId, body);
      return reply.code(201).send({ log: toPublicLog(row) });
    },
  );

  fastify.get(
    "/",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const query = logQuerySchema.parse(request.query ?? {});
      const result = await logs.list(request.auth!.userId, query);
      return reply.send({
        logs: result.rows.map(toPublicLog),
        totals: result.totals,
        meta: buildPaginationMeta(query, result.total),
      });
    },
  );

  fastify.delete(
    "/:id",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      await logs.remove(request.auth!.userId, id);
      return reply.send({ ok: true });
    },
  );
}
