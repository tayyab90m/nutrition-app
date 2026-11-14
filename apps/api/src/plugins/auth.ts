import fp from "fastify-plugin";
import fastifyJwt from "@fastify/jwt";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { env, isProduction } from "../config/env";
import { UnauthorizedError } from "../utils/errors";
import { durationSeconds, type AccessTokenPayload } from "../utils/tokens";

export const ACCESS_COOKIE = "nf_at";
export const REFRESH_COOKIE = "nf_rt";

export interface AuthContext {
  userId: string;
  sessionId: string;
  kind: "guest" | "registered";
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthContext;
  }
  interface FastifyInstance {
    /** 401s unless a live session backs the access token. */
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    /** Populates `request.auth` when a token is present, but never rejects. */
    optionalAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    setAuthCookies: (
      reply: FastifyReply,
      tokens: { accessToken: string; refreshToken: string },
    ) => void;
    clearAuthCookies: (reply: FastifyReply) => void;
  }
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: AccessTokenPayload;
    user: AccessTokenPayload;
  }
}

function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    // "lax" lets the PWA's own navigations carry the cookie while still
    // refusing cross-site POSTs; the CSRF check covers the rest.
    sameSite: "lax" as const,
    secure: isProduction,
    path: "/",
    maxAge: maxAgeSeconds,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export default fp(async function authPlugin(fastify: FastifyInstance) {
  await fastify.register(fastifyJwt, {
    secret: env.JWT_SECRET,
    sign: { expiresIn: env.ACCESS_TOKEN_TTL },
    // The PWA sends the access token as an httpOnly cookie. A bearer header
    // still works, for curl and for anything that is not a browser.
    cookie: { cookieName: ACCESS_COOKIE, signed: false },
  });

  async function resolve(request: FastifyRequest): Promise<AuthContext> {
    const payload = await request.jwtVerify<AccessTokenPayload>();

    // An access token is short-lived but not instantly revocable on its own.
    // Checking the session makes logout and reuse-detection take effect now.
    const session = await fastify.prisma.session.findUnique({
      where: { id: payload.sid },
      select: { id: true, userId: true, revokedAt: true, expiresAt: true },
    });
    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date()
    ) {
      throw new UnauthorizedError("Session is no longer valid", "session-ended");
    }

    return { userId: payload.sub, sessionId: payload.sid, kind: payload.kind };
  }

  fastify.decorate(
    "authenticate",
    async function authenticate(request: FastifyRequest, reply: FastifyReply) {
      try {
        request.auth = await resolve(request);
      } catch (err) {
        const message =
          err instanceof UnauthorizedError
            ? err.message
            : "Missing or invalid access token";
        return reply.code(401).send({
          error: { message, statusCode: 401, code: "unauthorized" },
        });
      }
    },
  );

  fastify.decorate(
    "optionalAuth",
    async function optionalAuth(request: FastifyRequest) {
      try {
        request.auth = await resolve(request);
      } catch {
        request.auth = undefined;
      }
    },
  );

  fastify.decorate(
    "setAuthCookies",
    function setAuthCookies(
      reply: FastifyReply,
      tokens: { accessToken: string; refreshToken: string },
    ) {
      reply.setCookie(
        ACCESS_COOKIE,
        tokens.accessToken,
        cookieOptions(durationSeconds(env.ACCESS_TOKEN_TTL)),
      );
      reply.setCookie(
        REFRESH_COOKIE,
        tokens.refreshToken,
        cookieOptions(durationSeconds(env.REFRESH_TOKEN_TTL)),
      );
    },
  );

  fastify.decorate(
    "clearAuthCookies",
    function clearAuthCookies(reply: FastifyReply) {
      for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
        reply.clearCookie(name, { path: "/" });
      }
    },
  );
});
