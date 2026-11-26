import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { env } from "../config/env";
import { UnauthorizedError } from "./errors";

export interface AccessTokenPayload {
  sub: string;
  /** Session id, so an access token can be tied back to a device. */
  sid: string;
  kind: "guest" | "registered";
}

export interface RefreshTokenPayload {
  sub: string;
  sid: string;
  /** Unique per issued token; the row in `refresh_tokens` is found by hash. */
  jti: string;
}

/**
 * The refresh token is signed with its own secret, so an access token can
 * never be replayed as a refresh token (and `env.ts` refuses to boot if the
 * two secrets match).
 */
export function signRefreshToken(
  input: Omit<RefreshTokenPayload, "jti">,
  jti: string = randomUUID(),
  issuedAt?: Date,
): {
  token: string;
  jti: string;
  expiresAt: Date;
} {
  const iat = issuedAt ? Math.floor(issuedAt.getTime() / 1000) : undefined;
  const token = jwt.sign({ ...input, jti, ...(iat === undefined ? {} : { iat }) }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.REFRESH_TOKEN_TTL as jwt.SignOptions["expiresIn"],
  });
  const decoded = jwt.decode(token) as { exp?: number } | null;
  const expiresAt = new Date((decoded?.exp ?? 0) * 1000);
  return { token, jti, expiresAt };
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  try {
    return jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
  } catch {
    throw new UnauthorizedError("Invalid or expired refresh token");
  }
}

/** Seconds in a `jwt`-style duration string, for cookie `maxAge`. */
export function durationSeconds(duration: string): number {
  const match = /^(\d+)\s*([smhdw]?)$/i.exec(duration.trim());
  if (!match) throw new Error(`Unsupported duration: ${duration}`);
  const amount = Number(match[1]);
  const unit = (match[2] ?? "s").toLowerCase();
  const factor: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
    w: 604800,
    "": 1,
  };
  return amount * (factor[unit] ?? 1);
}
