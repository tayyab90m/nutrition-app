/**
 * Environment is validated once, at import time. A misconfigured process must
 * fail to boot rather than start and behave subtly wrongly — most of all for
 * the three secrets and for CORS in production.
 */
import "dotenv/config";
import { z } from "zod";

const SECRET_MIN = 32;

const secret = (name: string) =>
  z
    .string({ required_error: `${name} is required` })
    .min(SECRET_MIN, `${name} must be at least ${SECRET_MIN} characters`);

const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    TEST_DATABASE_URL: z.string().optional(),

    JWT_SECRET: secret("JWT_SECRET"),
    JWT_REFRESH_SECRET: secret("JWT_REFRESH_SECRET"),
    COOKIE_SECRET: secret("COOKIE_SECRET"),

    PORT: z.coerce.number().int().positive().default(4000),
    HOST: z.string().default("0.0.0.0"),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    ACCESS_TOKEN_TTL: z.string().default("15m"),
    REFRESH_TOKEN_TTL: z.string().default("30d"),

    /** Comma-separated origin allowlist. "*" is refused in production. */
    CORS_ORIGIN: z.string().default("http://localhost:3000"),

    REDIS_URL: z.string().optional(),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
    RATE_LIMIT_WINDOW: z.string().default("1 minute"),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),

    COOKIE_DOMAIN: z.string().optional(),
    RESEND_API_KEY: z.string().min(1).optional(),
    RECOVERY_FROM_EMAIL: z.string().min(1).optional(),
    RECOVERY_WEB_ORIGIN: z.string().url().default("https://nutri-free.vercel.app"),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.JWT_SECRET === value.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["JWT_REFRESH_SECRET"],
        message:
          "JWT_REFRESH_SECRET must differ from JWT_SECRET: an access token " +
          "would otherwise verify as a refresh token",
      });
    }
    if (value.NODE_ENV === "production" && value.CORS_ORIGIN.trim() === "*") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CORS_ORIGIN"],
        message: 'CORS_ORIGIN cannot be "*" in production: list the origins',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export class EnvError extends Error {
  constructor(public readonly fieldErrors: Record<string, string[] | undefined>) {
    const summary = Object.entries(fieldErrors)
      .map(([field, messages]) => `${field}: ${(messages ?? []).join("; ")}`)
      .join("\n  ");
    super(`Invalid environment variables:\n  ${summary}`);
    this.name = "EnvError";
  }
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new EnvError(parsed.error.flatten().fieldErrors);
  }
  return parsed.data;
}

export const env = loadEnv();

export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";

/** Origins allowed to send credentialed requests. */
export function corsOrigins(): true | string[] {
  const raw = env.CORS_ORIGIN.trim();
  if (raw === "*") return true;
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}
