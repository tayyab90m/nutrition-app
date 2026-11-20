import type { FastifyRequest } from "fastify";
import { env, isTest } from "../config/env";

/**
 * Anything that could carry a secret or identify a person is redacted before
 * it reaches a log line. Logs are operational data, not a copy of the user's
 * health record.
 */
const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-csrf-token']",
  "req.headers['idempotency-key']",
  "res.headers['set-cookie']",
  "req.body.password",
  "req.body.email",
  "req.body.refreshToken",
  "req.body.token",
  "password",
  "email",
  "refreshToken",
  "accessToken",
  "passwordHash",
  "tokenHash",
  // The profile is health data: height, weight, age, conditions.
  "req.body.profile",
  "profile",
];

export function loggerOptions() {
  if (isTest) return false as const;
  return {
    level: env.LOG_LEVEL ?? "info",
    redact: { paths: REDACT_PATHS, censor: "[redacted]" },
    serializers: {
      req(request: FastifyRequest) {
        return {
          method: request.method,
          url: request.url,
          // A user id is enough to correlate; the IP is not logged by default.
          userId: request.auth?.userId,
        };
      },
    },
  };
}
