import type { FastifyInstance, FastifyRequest } from "fastify";
import { ConflictError, UnauthorizedError } from "../../utils/errors";
import { hashPassword, verifyPassword } from "../../utils/hash";
import { buildSessionService } from "./session.service";
import {
  toPublicUser,
  type GuestBody,
  type LoginBody,
  type RegisterBody,
  type UpgradeBody,
} from "./auth.schema";

const PUBLIC_USER_SELECT = {
  id: true,
  kind: true,
  email: true,
  emailVerifiedAt: true,
  region: true,
  locale: true,
  createdAt: true,
} as const;

export function buildAuthService(fastify: FastifyInstance) {
  const { prisma } = fastify;
  const sessions = buildSessionService(fastify);

  /**
   * A guest is a real user row with no credential. Everything the app stores
   * for them is theirs from the first tap, which is what makes the no-signup
   * promise more than a slogan: there is nothing to migrate later, only a
   * credential to add.
   */
  async function createGuest(body: GuestBody, request: FastifyRequest) {
    const email = body.email?.toLowerCase();
    const user = await prisma.user.create({
      data: {
        kind: "guest",
        ...(email ? { email } : {}),
        ...(body.region ? { region: body.region } : {}),
        ...(body.locale ? { locale: body.locale } : {}),
      },
      select: PUBLIC_USER_SELECT,
    }).catch((error: unknown) => {
      if (email && typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        throw new ConflictError("This email is already in use. Continue on the original browser or use another email.");
      }
      throw error;
    });
    const tokens = await sessions.start(user, request);
    return { user: toPublicUser(user), tokens };
  }

  async function register(body: RegisterBody, request: FastifyRequest) {
    const email = body.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictError("An account with this email already exists");
    }

    const passwordHash = await hashPassword(body.password);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          kind: "registered",
          email,
          ...(body.region ? { region: body.region } : {}),
          ...(body.locale ? { locale: body.locale } : {}),
        },
        select: PUBLIC_USER_SELECT,
      });
      await tx.credential.create({
        data: { userId: created.id, passwordHash, algo: "argon2id" },
      });
      return created;
    });

    const tokens = await sessions.start(user, request);
    return { user: toPublicUser(user), tokens };
  }

  /**
   * Turn the signed-in guest into a real account in place. The user id never
   * changes, so every profile, target, plan and log they already have is still
   * theirs — nothing is copied and nothing can be dropped on the way.
   */
  async function upgradeGuest(
    userId: string,
    body: UpgradeBody,
    request: FastifyRequest,
  ) {
    const email = body.email.toLowerCase();
    const current = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, kind: true },
    });
    if (!current) throw new UnauthorizedError("User no longer exists");
    if (current.kind === "registered") {
      throw new ConflictError("This account already has sign-in details");
    }

    const taken = await prisma.user.findUnique({ where: { email } });
    if (taken && taken.id !== userId) {
      throw new ConflictError("An account with this email already exists");
    }

    const passwordHash = await hashPassword(body.password);
    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: { kind: "registered", email },
        select: PUBLIC_USER_SELECT,
      });
      await tx.credential.create({
        data: { userId, passwordHash, algo: "argon2id" },
      });
      return updated;
    });

    // Re-issue on the current device so the access token carries the new kind.
    const tokens = await sessions.start(user, request);
    return { user: toPublicUser(user), tokens };
  }

  async function login(body: LoginBody, request: FastifyRequest) {
    const email = body.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      select: { ...PUBLIC_USER_SELECT, credential: true },
    });

    // One message for "no such email" and "wrong password", so the endpoint
    // cannot be used to find out who has an account.
    if (!user?.credential) {
      throw new UnauthorizedError("Invalid email or password");
    }
    const valid = await verifyPassword(body.password, user.credential.passwordHash);
    if (!valid) {
      throw new UnauthorizedError("Invalid email or password");
    }

    // Any row still on bcrypt is re-hashed with argon2id now that we have the
    // plaintext in hand.
    if (user.credential.algo === "bcrypt") {
      await prisma.credential.update({
        where: { userId: user.id },
        data: { passwordHash: await hashPassword(body.password), algo: "argon2id" },
      });
    }

    const { credential: _credential, ...publicFields } = user;
    const tokens = await sessions.start(publicFields, request);
    return { user: toPublicUser(publicFields), tokens };
  }

  async function me(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: PUBLIC_USER_SELECT,
    });
    if (!user) throw new UnauthorizedError("User no longer exists");
    return toPublicUser(user);
  }

  async function changeEmail(userId: string, address: string) {
    const email = address.trim().toLowerCase();
    const current = await me(userId);
    if (current.email === email) return current;
    const user = await prisma.user.update({
      where: { id: userId },
      data: { email, emailVerifiedAt: null },
      select: PUBLIC_USER_SELECT,
    }).catch((error: unknown) => {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        throw new ConflictError("This email is already linked to another plan.");
      }
      throw error;
    });
    return toPublicUser(user);
  }

  return { createGuest, register, upgradeGuest, login, me, changeEmail, sessions };
}
