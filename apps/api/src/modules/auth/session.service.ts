import type { FastifyInstance, FastifyRequest } from "fastify";
import { env } from "../../config/env";
import { UnauthorizedError } from "../../utils/errors";
import { hashToken } from "../../utils/hash";
import {
  durationSeconds,
  signRefreshToken,
  verifyRefreshToken,
  type AccessTokenPayload,
} from "../../utils/tokens";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  userId: string;
}

/**
 * Sessions are per device. Fuelio kept one refresh-token hash on the user row,
 * which means signing in on a phone silently ends the desktop session; here a
 * session owns its own chain of refresh tokens, and a replayed token kills
 * that one chain and nothing else.
 */
export function buildSessionService(fastify: FastifyInstance) {
  const { prisma } = fastify;

  function deviceOf(request: FastifyRequest) {
    const agent = request.headers["user-agent"];
    return {
      userAgent: (Array.isArray(agent) ? agent[0] : agent)?.slice(0, 512) ?? null,
      ip: request.ip,
    };
  }

  function signAccessToken(payload: AccessTokenPayload): string {
    return fastify.jwt.sign(payload);
  }

  /** Open a new session for a device and issue its first token pair. */
  async function start(
    user: { id: string; kind: "guest" | "registered" },
    request: FastifyRequest,
  ): Promise<TokenPair> {
    const expiresAt = new Date(
      Date.now() + durationSeconds(env.REFRESH_TOKEN_TTL) * 1000,
    );
    const device = deviceOf(request);

    return prisma.$transaction(async (tx) => {
      const session = await tx.session.create({
        data: { userId: user.id, expiresAt, ...device },
      });
      const refresh = signRefreshToken({ sub: user.id, sid: session.id });
      await tx.refreshToken.create({
        data: {
          sessionId: session.id,
          tokenHash: hashToken(refresh.token),
          expiresAt: refresh.expiresAt,
        },
      });
      return {
        accessToken: signAccessToken({
          sub: user.id,
          sid: session.id,
          kind: user.kind,
        }),
        refreshToken: refresh.token,
        sessionId: session.id,
        userId: user.id,
      };
    });
  }

  /**
   * Rotate a refresh token.
   *
   * A token that has already been rotated is a replay: either it leaked, or a
   * client raced itself. Either way we cannot tell the two apart, so the whole
   * session is revoked and that device has to sign in again.
   */
  async function rotate(token: string, request: FastifyRequest): Promise<TokenPair> {
    const payload = verifyRefreshToken(token);
    const tokenHash = hashToken(token);

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { session: true },
    });

    if (!stored || stored.session.userId !== payload.sub) {
      throw new UnauthorizedError(
        "Invalid or expired refresh token",
        "invalid-refresh-token",
      );
    }

    if (stored.rotatedAt !== null) {
      await prisma.session.update({
        where: { id: stored.sessionId },
        data: { revokedAt: new Date(), revokedReason: "reuse-detected" },
      });
      fastify.log.warn(
        { sessionId: stored.sessionId, userId: stored.session.userId },
        "refresh token reuse detected; session revoked",
      );
      throw new UnauthorizedError(
        "This refresh token was already used. The session has been ended for safety.",
        "refresh-token-reused",
      );
    }

    const now = new Date();
    if (
      stored.session.revokedAt !== null ||
      stored.expiresAt <= now ||
      stored.session.expiresAt <= now
    ) {
      throw new UnauthorizedError(
        "Invalid or expired refresh token",
        "invalid-refresh-token",
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: stored.session.userId },
      select: { id: true, kind: true },
    });
    if (!user) {
      throw new UnauthorizedError("User no longer exists", "user-deleted");
    }

    const device = deviceOf(request);

    return prisma.$transaction(async (tx) => {
      // Guard the rotation itself: two concurrent refreshes with the same token
      // must not both succeed, so only the update that still sees rotatedAt
      // NULL wins.
      const claimed = await tx.refreshToken.updateMany({
        where: { id: stored.id, rotatedAt: null },
        data: { rotatedAt: now },
      });
      if (claimed.count === 0) {
        throw new UnauthorizedError(
          "Invalid or expired refresh token",
          "invalid-refresh-token",
        );
      }

      const next = signRefreshToken({ sub: user.id, sid: stored.sessionId });
      await tx.refreshToken.create({
        data: {
          sessionId: stored.sessionId,
          tokenHash: hashToken(next.token),
          expiresAt: next.expiresAt,
        },
      });
      await tx.session.update({
        where: { id: stored.sessionId },
        data: { lastUsedAt: now, ...device },
      });

      return {
        accessToken: signAccessToken({
          sub: user.id,
          sid: stored.sessionId,
          kind: user.kind,
        }),
        refreshToken: next.token,
        sessionId: stored.sessionId,
        userId: user.id,
      };
    });
  }

  /** End one device's session. Other devices stay signed in. */
  async function revoke(sessionId: string, reason = "logout") {
    await prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  async function revokeAll(userId: string, reason = "logout-all") {
    await prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  async function list(userId: string, currentSessionId: string) {
    const sessions = await prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: "desc" },
      select: {
        id: true,
        userAgent: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
      },
    });
    return sessions.map((session) => ({
      ...session,
      createdAt: session.createdAt.toISOString(),
      lastUsedAt: session.lastUsedAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      current: session.id === currentSessionId,
    }));
  }

  return { start, rotate, revoke, revokeAll, list };
}
