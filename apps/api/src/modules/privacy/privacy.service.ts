import type { FastifyInstance, FastifyRequest } from "fastify";
import { MEDICAL_DISCLAIMER } from "@nutrifree/engine";

/**
 * AGENTS.md: data minimisation, an export endpoint, a delete endpoint and a
 * consent log. The consent trail deliberately outlives the user row — a
 * deletion is itself an event worth being able to prove.
 */
export function buildPrivacyService(fastify: FastifyInstance) {
  const { prisma } = fastify;

  async function recordConsent(
    userId: string | null,
    kind: string,
    granted: boolean,
    request: FastifyRequest,
    detail?: string,
  ) {
    const agent = request.headers["user-agent"];
    return prisma.consentLog.create({
      data: {
        userId,
        kind,
        granted,
        ...(detail ? { detail } : {}),
        ip: request.ip,
        userAgent: (Array.isArray(agent) ? agent[0] : agent)?.slice(0, 512) ?? null,
      },
    });
  }

  /** Everything we hold about this user, in one JSON document they can keep. */
  async function exportAll(userId: string, request: FastifyRequest) {
    const [user, profile, targets, plans, logs, weighIns, consents, sessions, websiteData] =
      await prisma.$transaction([
        prisma.user.findUniqueOrThrow({
          where: { id: userId },
          select: {
            id: true,
            kind: true,
            email: true,
            region: true,
            locale: true,
            createdAt: true,
          },
        }),
        prisma.profile.findUnique({ where: { userId } }),
        prisma.target.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
        prisma.plan.findMany({
          where: { userId },
          orderBy: { createdAt: "asc" },
          include: { meals: { orderBy: { position: "asc" } } },
        }),
        prisma.foodLog.findMany({ where: { userId }, orderBy: { loggedAt: "asc" } }),
        prisma.weighIn.findMany({ where: { userId }, orderBy: { measuredOn: "asc" } }),
        prisma.consentLog.findMany({
          where: { userId },
          orderBy: { createdAt: "asc" },
        }),
        prisma.session.findMany({
          where: { userId },
          orderBy: { createdAt: "asc" },
          // Never export token material, not even a hash.
          select: {
            id: true,
            userAgent: true,
            createdAt: true,
            lastUsedAt: true,
            expiresAt: true,
            revokedAt: true,
            revokedReason: true,
          },
        }),
        prisma.accountState.findUnique({ where: { userId }, select: { state: true, updatedAt: true } }),
      ]);

    await recordConsent(userId, "data-export", true, request);

    return {
      exportedAt: new Date().toISOString(),
      format: "nutrifree.export.v1",
      disclaimer: MEDICAL_DISCLAIMER,
      user,
      profile,
      targets,
      plans,
      foodLogs: logs,
      weighIns,
      consentLog: consents,
      sessions,
      websiteData,
    };
  }

  /**
   * Delete the account for real. Every owned row cascades from `users`; the
   * consent log keeps its rows with a null user id, so what remains is the
   * fact that a deletion happened and nothing that identifies who.
   */
  async function deleteAccount(userId: string, request: FastifyRequest) {
    await recordConsent(
      userId,
      "account-deletion",
      true,
      request,
      "requested by the account holder",
    );

    await prisma.$transaction(async (tx) => {
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: "account-deleted" },
      });
      await tx.user.delete({ where: { id: userId } });
    });
  }

  async function listConsents(userId: string) {
    return prisma.consentLog.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  }

  return { recordConsent, exportAll, deleteAccount, listConsents };
}
