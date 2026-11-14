import fp from "fastify-plugin";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import cookie from "@fastify/cookie";
import csrf from "@fastify/csrf-protection";
import rateLimit from "@fastify/rate-limit";
import Redis from "ioredis";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { corsOrigins, env, isProduction } from "../config/env";
import {
  memoryCounters,
  redisCounters,
  type CounterStore,
} from "../utils/counters";
import { durationSeconds } from "../utils/tokens";

declare module "fastify" {
  interface FastifyInstance {
    counters: CounterStore;
    redis: Redis | null;
    /** Fixed-window limit keyed by the caller's identity, not their IP. */
    identityRateLimit: (
      max: number,
      windowSeconds: number,
    ) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export default fp(async function securityPlugin(fastify: FastifyInstance) {
  const redis = env.REDIS_URL
    ? new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: false })
    : null;
  if (redis) redis.on("error", (err) => fastify.log.error({ err }, "redis"));

  const counters = redis ? redisCounters(redis) : memoryCounters();
  fastify.decorate("redis", redis);
  fastify.decorate("counters", counters);

  await fastify.register(helmet, {
    // The API serves JSON to a separate origin; a CSP for it buys nothing and
    // the defaults would block nothing it does.
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "same-site" },
  });

  await fastify.register(cors, {
    origin: corsOrigins(),
    // Cookies are the transport, so the browser must be allowed to send them.
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: [
      "content-type",
      "authorization",
      "x-csrf-token",
      "idempotency-key",
    ],
  });

  await fastify.register(cookie, {
    secret: env.COOKIE_SECRET,
    parseOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
      path: "/",
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    },
  });

  await fastify.register(csrf, {
    sessionPlugin: "@fastify/cookie",
    cookieKey: "nf_csrf_secret",
    cookieOpts: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
      path: "/",
      signed: true,
    },
  });

  // Layer one: per IP, applied to everything.
  await fastify.register(rateLimit, {
    global: true,
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_WINDOW,
    ...(redis ? { redis } : {}),
    keyGenerator: (request) => `ip:${request.ip}`,
    allowList: (request) => request.url === "/health",
    errorResponseBuilder: (_request, context) => ({
      error: {
        message: `Too many requests. Try again in ${context.after}.`,
        statusCode: 429,
        code: "rate-limited",
      },
    }),
  });

  // Layer two: per identity. An IP limit alone lets one account hammer the API
  // from many addresses, and a shared NAT lets one address throttle a street.
  fastify.decorate(
    "identityRateLimit",
    (max: number, windowSeconds: number) =>
      async function enforce(request: FastifyRequest, reply: FastifyReply) {
        const identity = request.auth?.userId ?? `ip:${request.ip}`;
        const key = `rl:identity:${identity}:${request.routeOptions.url ?? request.url}`;
        const count = await fastify.counters.hit(key, windowSeconds);
        if (count > max) {
          reply.header("retry-after", String(windowSeconds));
          return reply.code(429).send({
            error: {
              message: `Too many requests. Try again in ${windowSeconds} seconds.`,
              statusCode: 429,
              code: "rate-limited",
            },
          });
        }
      },
  );

  /**
   * CSRF applies to cookie-authenticated writes only. A request carrying a
   * bearer token had to read that token from somewhere a cross-site form
   * cannot, so the double-submit check is redundant there — and demanding it
   * would break non-browser clients for no gain.
   */
  fastify.addHook("onRequest", async (request, reply) => {
    if (!UNSAFE_METHODS.has(request.method)) return;
    if (request.headers.authorization) return;
    const cookies = request.cookies as Record<string, string | undefined>;
    if (!cookies.nf_at && !cookies.nf_rt) return;
    // `csrfProtection` is a callback-style hook; await its verdict so a
    // failure rejects the request instead of racing the handler.
    await new Promise<void>((resolve, reject) => {
      fastify.csrfProtection(request, reply, (err?: Error | null) =>
        err ? reject(err) : resolve(),
      );
    });
  });

  fastify.addHook("onClose", async () => {
    await counters.close();
  });

  fastify.log.info(
    { rateLimitStore: counters.kind },
    "security plugins registered",
  );
});

export const RATE_LIMIT_WINDOW_SECONDS = () =>
  durationSeconds(
    env.RATE_LIMIT_WINDOW.replace(" minute", "m")
      .replace(" minutes", "m")
      .replace(" second", "s")
      .replace(" seconds", "s")
      .replace(/\s/g, ""),
  );
