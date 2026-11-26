import { z } from "zod";
import { buildEmailRecovery } from "./email-recovery";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { env } from "../../config/env";
import { REFRESH_COOKIE } from "../../plugins/auth";
import { UnauthorizedError } from "../../utils/errors";
import { buildAuthService } from "./auth.service";
import {
  guestBodySchema,
  loginBodySchema,
  refreshBodySchema,
  registerBodySchema,
  upgradeBodySchema,
  type PublicUser,
} from "./auth.schema";
import type { TokenPair } from "./session.service";

export default async function authRoutes(fastify: FastifyInstance) {
  const auth = buildAuthService(fastify);
  const recovery = buildEmailRecovery(fastify);

  // Signing in and registering are the endpoints worth guessing at, so they
  // get a far tighter per-identity window than the rest of the API.
  const strict = {
    config: {
      rateLimit: {
        max: env.AUTH_RATE_LIMIT_MAX,
        timeWindow: env.RATE_LIMIT_WINDOW,
        keyGenerator: (request: FastifyRequest) => `auth:${request.ip}`,
      },
    },
  };

  /**
   * Cookies by default; the body only when the client asked for it. A browser
   * that never sees the token cannot leak it to a script.
   */
  function deliver(
    reply: FastifyReply,
    result: { user: PublicUser; tokens: TokenPair },
    delivery: "cookie" | "body",
    statusCode = 200,
  ) {
    fastify.setAuthCookies(reply, result.tokens);
    const csrfToken = reply.generateCsrf();
    const body: Record<string, unknown> = {
      user: result.user,
      sessionId: result.tokens.sessionId,
      csrfToken,
    };
    if (delivery === "body") {
      body.accessToken = result.tokens.accessToken;
      body.refreshToken = result.tokens.refreshToken;
    }
    return reply.code(statusCode).send(body);
  }

  /** A fresh CSRF token, for a PWA that still holds its cookies after a reload. */
  fastify.get("/csrf", async (_request, reply) => {
    return reply.send({ csrfToken: reply.generateCsrf() });
  });

  fastify.post("/guest", async (request, reply) => {
    const body = guestBodySchema.omit({ email: true }).parse(request.body ?? {});
    const result = await auth.createGuest(body, request);
    return deliver(reply, result, body.tokenDelivery, 201);
  });

  fastify.post("/email", strict, async (request, reply) => {
    const body = guestBodySchema.required({ email: true }).parse(request.body);
    const result = await auth.createGuest(body, request);
    return deliver(reply, result, "cookie", 201);
  });

  fastify.post("/recovery", strict, async (request, reply) => {
    const { email } = guestBodySchema.required({ email: true }).pick({ email: true }).parse(request.body);
    await recovery.send(email);
    return reply.header("Cache-Control", "no-store").code(202).send({ ok: true });
  });

  fastify.post("/recovery/confirm", strict, async (request, reply) => {
    const { email, code } = guestBodySchema.required({ email: true }).pick({ email: true })
      .extend({ code: z.string().trim().regex(/^[A-Za-z0-9_-]{12}$/) }).parse(request.body);
    const user = await recovery.consume(email, code);
    const tokens = await auth.sessions.start(user, request);
    reply.header("Cache-Control", "no-store");
    return deliver(reply, { user, tokens }, "cookie");
  });

  fastify.patch("/email", { ...strict, preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { email } = guestBodySchema.required({ email: true }).pick({ email: true }).parse(request.body);
    const user = await auth.changeEmail(request.auth!.userId, email);
    return reply.header("Cache-Control", "no-store").send({ user });
  });

  fastify.post("/register", strict, async (request, reply) => {
    const body = registerBodySchema.parse(request.body);
    const result = await auth.register(body, request);
    return deliver(reply, result, body.tokenDelivery, 201);
  });

  fastify.post("/login", strict, async (request, reply) => {
    const body = loginBodySchema.parse(request.body);
    const result = await auth.login(body, request);
    return deliver(reply, result, body.tokenDelivery);
  });

  fastify.post(
    "/upgrade",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const body = upgradeBodySchema.parse(request.body);
      const result = await auth.upgradeGuest(request.auth!.userId, body, request);
      return deliver(reply, result, body.tokenDelivery);
    },
  );

  fastify.post("/refresh", async (request, reply) => {
    const body = refreshBodySchema.parse(request.body ?? {});
    const cookies = request.cookies as Record<string, string | undefined>;
    const token = body.refreshToken ?? cookies[REFRESH_COOKIE];
    if (!token) {
      throw new UnauthorizedError("No refresh token provided", "no-refresh-token");
    }
    const tokens = await auth.sessions.rotate(token, request, body.renewalId);
    const user = await auth.me(tokens.userId);
    return deliver(reply, { user, tokens }, body.tokenDelivery);
  });

  fastify.post(
    "/logout",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      await auth.sessions.revoke(request.auth!.sessionId, "logout");
      fastify.clearAuthCookies(reply);
      return reply.send({ ok: true });
    },
  );

  fastify.post(
    "/logout-all",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      await auth.sessions.revokeAll(request.auth!.userId, "logout-all");
      fastify.clearAuthCookies(reply);
      return reply.send({ ok: true });
    },
  );

  fastify.get(
    "/me",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      return reply.send({ user: await auth.me(request.auth!.userId) });
    },
  );

  fastify.get(
    "/sessions",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const { userId, sessionId } = request.auth!;
      return reply.send({ sessions: await auth.sessions.list(userId, sessionId) });
    },
  );

  fastify.delete(
    "/sessions/:id",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { userId } = request.auth!;
      // Scoped to the caller: one user cannot end another user's session.
      const session = await fastify.prisma.session.findFirst({
        where: { id, userId },
        select: { id: true },
      });
      if (!session) {
        return reply.code(404).send({
          error: { message: "Session not found", statusCode: 404, code: "not-found" },
        });
      }
      await auth.sessions.revoke(id, "revoked-by-user");
      return reply.send({ ok: true });
    },
  );
}
