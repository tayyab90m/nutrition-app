import type { FastifyInstance } from "fastify";
import { env } from "../../config/env";
import { AppError, UnauthorizedError } from "../../utils/errors";
import { hashToken, randomToken } from "../../utils/hash";
import { toPublicUser } from "./auth.schema";

export function buildEmailRecovery(app: FastifyInstance) {
  const { prisma } = app;

  async function send(address: string) {
    const { RECOVERY_EMAIL_FROM: from, RECOVERY_EMAIL_TEMPLATE_ID: templateId, RESEND_API_KEY: key } = env;
    if (!from || !key) {
      throw new AppError("Email recovery is temporarily unavailable.", 503);
    }
    const email = address.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) return;

    const token = randomToken(9);
    const now = new Date();
    const data = {
      email,
      tokenHash: hashToken(`${email}:${token}`),
      requestedAt: now,
      expiresAt: new Date(now.getTime() + 15 * 60_000),
      consumedAt: null,
    };
    const issued = await prisma.$transaction(async (tx) => {
      const updated = await tx.emailRecoveryLink.updateMany({
        where: { userId: user.id, requestedAt: { lte: new Date(now.getTime() - 60_000) } },
        data,
      });
      if (updated.count) return true;
      const created = await tx.emailRecoveryLink.createMany({
        data: { ...data, userId: user.id },
        skipDuplicates: true,
      });
      return created.count === 1;
    });
    if (!issued) return;

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          from, to: email,
          subject: "Your NutriFree recovery code",
          ...(templateId ? { template: { id: templateId, variables: { recovery_code: token } } } : {
            text: `Enter this code to open your saved NutriFree plan:\n\n${token}\n\nThis code expires in 15 minutes and can be used once. If you didn’t request it, you can ignore this email.`,
          }),
        }),
      });
      if (!response.ok) {
        app.log.warn({ providerStatus: response.status }, "Resend rejected NutriFree recovery email");
      }
    } catch (error) {
      app.log.warn({
        errorType: error instanceof Error ? error.name : "Unknown",
      }, "Could not reach Resend for NutriFree recovery email");
    }
  }

  async function consume(address: string, token: string) {
    const email = address.toLowerCase();
    const tokenHash = hashToken(`${email}:${token}`);
    const now = new Date();
    const invalid = () => new UnauthorizedError("This code is invalid or expired. Request a new one.", "invalid-recovery-code");

    return prisma.$transaction(async (tx) => {
      const link = await tx.emailRecoveryLink.findUnique({ where: { tokenHash } });
      if (!link || link.consumedAt || link.expiresAt <= now) throw invalid();
      const verified = await tx.user.updateMany({
        where: { id: link.userId, email: link.email },
        data: { emailVerifiedAt: now },
      });
      if (!verified.count) throw invalid();
      const consumed = await tx.emailRecoveryLink.updateMany({
        where: { tokenHash, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (!consumed.count) throw invalid();
      return toPublicUser(await tx.user.findUniqueOrThrow({ where: { id: link.userId } }));
    });
  }

  return { send, consume };
}
