import fp from "fastify-plugin";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { Prisma } from "@nutrifree/db";
import { BadRequestError, ConflictError } from "../utils/errors";
import { sha256 } from "../utils/hash";

declare module "fastify" {
  interface FastifyRequest {
    idempotency?: { key: string; requestHash: string };
  }
  interface FastifyInstance {
    /**
     * preHandler for writes. With an `Idempotency-Key` header the response is
     * recorded and a repeat of the same key replays it, so a queued offline
     * write that is retried cannot create a second row.
     */
    idempotent: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

const MAX_KEY_LENGTH = 255;

export default fp(async function idempotencyPlugin(fastify: FastifyInstance) {
  fastify.decorate(
    "idempotent",
    async function idempotent(request: FastifyRequest, reply: FastifyReply) {
      const header = request.headers["idempotency-key"];
      if (header === undefined) return;

      const key = Array.isArray(header) ? header[0] : header;
      if (!key || key.length > MAX_KEY_LENGTH) {
        throw new BadRequestError(
          "Idempotency-Key must be a single value of at most 255 characters",
          "bad-idempotency-key",
        );
      }

      const userId = request.auth?.userId;
      if (!userId) return;

      const requestHash = sha256(
        `${request.method} ${request.routeOptions.url ?? request.url} ${JSON.stringify(request.body ?? null)}`,
      );

      const existing = await fastify.prisma.idempotencyKey.findUnique({
        where: { userId_key: { userId, key } },
      });

      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new ConflictError(
            "This Idempotency-Key was already used for a different request",
            "idempotency-key-reused",
          );
        }
        reply.header("idempotent-replay", "true");
        return reply.code(existing.statusCode).send(existing.responseBody);
      }

      request.idempotency = { key, requestHash };
    },
  );

  // Recorded after the handler has succeeded, so a failed write leaves the key
  // free to be retried.
  fastify.addHook("onSend", async (request, reply, payload) => {
    const record = request.idempotency;
    const userId = request.auth?.userId;
    if (!record || !userId) return payload;
    if (reply.statusCode >= 400) return payload;
    if (typeof payload !== "string") return payload;

    try {
      await fastify.prisma.idempotencyKey.create({
        data: {
          userId,
          key: record.key,
          method: request.method,
          path: request.routeOptions.url ?? request.url,
          requestHash: record.requestHash,
          statusCode: reply.statusCode,
          responseBody: JSON.parse(payload) as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      // Two concurrent retries of the same key: the first one wins and the
      // second's response is identical, so there is nothing to repair.
      if (
        !(
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        )
      ) {
        fastify.log.error({ err }, "failed to record idempotency key");
      }
    }
    return payload;
  });
});
