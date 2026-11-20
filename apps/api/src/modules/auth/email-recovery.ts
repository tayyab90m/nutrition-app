import { randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { env, isProduction } from "../../config/env";
import { AppError, UnauthorizedError } from "../../utils/errors";
import { hashToken } from "../../utils/hash";
import { toPublicUser } from "./auth.schema";
import { buildSessionService } from "./session.service";

const LIFETIME_MS = 15 * 60_000;
const COOLDOWN_MS = 90_000;

export function buildEmailRecovery(app: FastifyInstance) {
  const { prisma } = app;
  const sessions = buildSessionService(app);

  async function send(email: string) {
    const { RESEND_API_KEY, RECOVERY_FROM_EMAIL, RECOVERY_WEB_ORIGIN } = env;
    const origin = new URL(RECOVERY_WEB_ORIGIN);
    if (!RESEND_API_KEY || !RECOVERY_FROM_EMAIL ||
      (origin.protocol !== "https:" && (isProduction || origin.protocol !== "http:"))) {
      throw new AppError("Recovery emails are temporarily unavailable.", 503, "recovery-unavailable");
    }
    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, email: true },
    });
    if (!user?.email) return;

    const now = new Date();
    const token = randomBytes(32).toString("base64url");
    const record = {
      tokenHash: hashToken(token),
      email: user.email,
      expiresAt: new Date(now.getTime() + LIFETIME_MS),
      requestedAt: now,
      consumedAt: null,
    };
    const claimed = await prisma.$transaction(async (tx) => {
      const created = await tx.emailRecoveryLink.createMany({ data: { userId: user.id, ...record }, skipDuplicates: true });
      if (created.count) return true;
      const updated = await tx.emailRecoveryLink.updateMany({
        where: { userId: user.id, requestedAt: { lte: new Date(now.getTime() - COOLDOWN_MS) } },
        data: record,
      });
      return updated.count === 1;
    });
    if (!claimed) return;

    const link = new URL("/recover", origin);
    link.hash = new URLSearchParams({ token }).toString();
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: RECOVERY_FROM_EMAIL,
          to: [user.email],
          subject: "Open your saved NutriFree plan",
          text: `Open this one-time link to load your NutriFree dashboard:\n\n${link.href}\n\nThe link expires in 15 minutes. If you didn’t request it, you can ignore this email.`,
        }),
      });
      if (!response.ok) app.log.warn({ statusCode: response.status }, "Recovery email delivery failed");
    } catch {
      app.log.warn("Recovery email delivery failed");
    }
  }

  async function redeem(token: string, request: FastifyRequest) {
    const tokenHash = hashToken(token);
    const invalid = () => new UnauthorizedError("This recovery link expired or was already used. Request a new link.", "invalid-recovery-link");
    const user = await prisma.$transaction(async (tx) => {
      const link = await tx.emailRecoveryLink.findUnique({
        where: { tokenHash },
        select: { userId: true, email: true },
      });
      if (!link) throw invalid();
      const account = await tx.user.findUnique({ where: { id: link.userId } });
      if (!account || account.email !== link.email) throw invalid();
      // Consume atomically so concurrent requests cannot reuse a link.
      const consumed = await tx.emailRecoveryLink.updateMany({
        where: { tokenHash, consumedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) throw invalid();

      const verified = await tx.user.updateMany({
        where: { id: link.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      if (verified.count) {
        // An email on a legacy guest account was self-reported. Only the inbox
        // owner can retain access once that address is verified.
        await tx.session.updateMany({
          where: { userId: link.userId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: "email-verified" },
        });
      }
      return tx.user.findUniqueOrThrow({ where: { id: link.userId } });
    });
    return { user: toPublicUser(user), tokens: await sessions.start(user, request) };
  }

  return { send, redeem };
}
