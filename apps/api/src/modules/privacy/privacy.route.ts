import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { buildPrivacyService } from "./privacy.service";

const consentBodySchema = z.object({
  kind: z.enum([
    "terms",
    "photo-upload",
    "analytics",
    "health-data-processing",
  ]),
  granted: z.boolean(),
  detail: z.string().max(500).optional(),
});

const deleteBodySchema = z.object({
  /** Typed confirmation, so a stray DELETE cannot wipe an account. */
  confirm: z.literal("DELETE MY ACCOUNT"),
});

export default async function privacyRoutes(fastify: FastifyInstance) {
  const privacy = buildPrivacyService(fastify);
  const authenticated = { preHandler: [fastify.authenticate] };

  fastify.get(
    "/export",
    {
      preHandler: [fastify.authenticate, fastify.identityRateLimit(5, 3600)],
    },
    async (request, reply) => {
      const data = await privacy.exportAll(request.auth!.userId, request);
      return reply
        .header(
          "content-disposition",
          `attachment; filename="nutrifree-export-${data.exportedAt.slice(0, 10)}.json"`,
        )
        .send(data);
    },
  );

  fastify.post("/consent", authenticated, async (request, reply) => {
    const body = consentBodySchema.parse(request.body);
    const row = await privacy.recordConsent(
      request.auth!.userId,
      body.kind,
      body.granted,
      request,
      body.detail,
    );
    return reply.code(201).send({
      consent: {
        id: row.id,
        kind: row.kind,
        granted: row.granted,
        createdAt: row.createdAt.toISOString(),
      },
    });
  });

  fastify.get("/consent", authenticated, async (request, reply) => {
    const rows = await privacy.listConsents(request.auth!.userId);
    return reply.send({
      consents: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        granted: row.granted,
        detail: row.detail,
        createdAt: row.createdAt.toISOString(),
      })),
    });
  });

  fastify.delete("/account", authenticated, async (request, reply) => {
    deleteBodySchema.parse(request.body);
    await privacy.deleteAccount(request.auth!.userId, request);
    fastify.clearAuthCookies(reply);
    return reply.send({ ok: true, deleted: true });
  });
}
