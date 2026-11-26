import { createHmac } from "node:crypto";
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

const RENEWAL_RETRY_MS = 5 * 60 * 1000;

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

  /** Rotate once. Only a retry of the same keyed attempt may recover its successor. */
  async function rotate(token: string, request: FastifyRequest, renewalId?: string): Promise<TokenPair> {
    const payload = verifyRefreshToken(token);
    const tokenHash = hashToken(token);
    const renewalHash = renewalId ? hashToken(renewalId) : null;
    const findStored = () => prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { session: { include: { user: { select: { id: true, kind: true } } } } },
    });
    const invalid = () => new UnauthorizedError("Invalid or expired refresh token", "invalid-refresh-token");

    const stored = await findStored();
    if (!stored || stored.sessionId !== payload.sid || stored.session.userId !== payload.sub) throw invalid();

    const sessionId = stored.sessionId;
    const user = stored.session.user;
    const input = { sub: user.id, sid: sessionId };
    const now = new Date();
    if (stored.session.revokedAt || stored.expiresAt <= now || stored.session.expiresAt <= now) throw invalid();

    // Reconstruct the same successor without persisting a plaintext credential.
    function successor(issuedAt: Date) {
      const jti = renewalHash ? createHmac("sha256", env.JWT_REFRESH_SECRET)
        .update(`refresh-successor:${tokenHash}:${renewalHash}`)
        .digest("hex") : undefined;
      return signRefreshToken(input, jti, issuedAt);
    }

    function pair(refreshToken: string): TokenPair {
      return {
        accessToken: signAccessToken({ ...input, kind: user.kind }),
        refreshToken,
        sessionId,
        userId: user.id,
      };
    }

    if (!stored.rotatedAt) {
      const next = successor(now);
      const claimed = await prisma.$transaction(async (tx) => {
        const result = await tx.refreshToken.updateMany({
          where: { id: stored.id, rotatedAt: null, session: { revokedAt: null, expiresAt: { gt: now } } },
          data: { rotatedAt: now, renewalHash },
        });
        if (result.count === 0) return false;

        await tx.refreshToken.create({
          data: { sessionId, tokenHash: hashToken(next.token), expiresAt: next.expiresAt },
        });
        await tx.session.update({
          where: { id: sessionId },
          data: { lastUsedAt: now, ...deviceOf(request) },
        });
        return true;
      });

      if (claimed) return pair(next.token);
    }

    // Concurrent callers can see an unrotated token before the winning transaction commits.
    const rotated = stored.rotatedAt ? stored : await findStored();
    if (!rotated?.rotatedAt || rotated.session.revokedAt) throw invalid();

    if (renewalHash && rotated.renewalHash === renewalHash &&
      Date.now() - rotated.rotatedAt.getTime() <= RENEWAL_RETRY_MS) {
      const next = successor(rotated.rotatedAt);
      const current = await prisma.refreshToken.findFirst({
        where: {
          sessionId, tokenHash: hashToken(next.token), rotatedAt: null,
          expiresAt: { gt: new Date() }, session: { revokedAt: null, expiresAt: { gt: new Date() } },
        },
        select: { id: true },
      });
      if (!current) throw invalid();
      return pair(next.token);
    }

    await revoke(sessionId, "reuse-detected");
    fastify.log.warn({ sessionId, userId: user.id }, "refresh token reuse detected; session revoked");
    throw new UnauthorizedError(
      "This refresh token was already used. The session has been ended for safety.",
      "refresh-token-reused",
    );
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
