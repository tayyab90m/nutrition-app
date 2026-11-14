import argon2 from "argon2";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * argon2id with OWASP's 2024 baseline (19 MiB, 2 passes, 1 lane). Dropping
 * bcrypt also drops its 72-byte truncation.
 */
const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  try {
    return await argon2.verify(passwordHash, password);
  } catch {
    // A malformed or foreign hash is a failed verification, not a 500.
    return false;
  }
}

/**
 * Refresh tokens are already high-entropy, so a fast deterministic SHA-256 is
 * both enough and necessary — we look rows up by hash. The raw token is never
 * persisted.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Constant-time string compare, for secrets that arrive from the client. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
