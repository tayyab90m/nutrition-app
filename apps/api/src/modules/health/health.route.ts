import type { FastifyInstance } from "fastify";

/**
 * `/health` says the process is up; `/ready` says it can actually serve, which
 * is the one an orchestrator should gate traffic on. They are separate because
 * a process that is alive but cannot reach Postgres should be restarted, not
 * sent requests.
 */
export default async function healthRoutes(fastify: FastifyInstance) {
  fastify.get("/health", async () => ({ status: "ok" }));

  fastify.get("/ready", async (_request, reply) => {
    const checks: Record<string, "ok" | "down"> = {};

    try {
      await fastify.prisma.$queryRaw`SELECT 1`;
      checks.database = "ok";
    } catch (err) {
      fastify.log.error({ err }, "readiness: database unreachable");
      checks.database = "down";
    }

    if (fastify.redis) {
      try {
        await fastify.redis.ping();
        checks.redis = "ok";
      } catch (err) {
        fastify.log.error({ err }, "readiness: redis unreachable");
        checks.redis = "down";
      }
    }

    const ready = Object.values(checks).every((state) => state === "ok");
    return reply.code(ready ? 200 : 503).send({
      status: ready ? "ready" : "not-ready",
      checks,
      // Named so a per-process memory limiter in production is visible rather
      // than a silent downgrade.
      rateLimitStore: fastify.counters.kind,
    });
  });
}
