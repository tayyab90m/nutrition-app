import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import sensible from "@fastify/sensible";
import { loggerOptions } from "./utils/logging";
import errorHandlerPlugin from "./plugins/errorHandler";
import prismaPlugin from "./plugins/prisma";
import securityPlugin from "./plugins/security";
import authPlugin from "./plugins/auth";
import idempotencyPlugin from "./plugins/idempotency";

import healthRoutes from "./modules/health/health.route";
import authRoutes from "./modules/auth/auth.route";
import onboardingRoutes from "./modules/profile/onboarding.route";
import profileRoutes from "./modules/profile/profile.route";
import targetsRoutes from "./modules/targets/targets.route";
import plansRoutes from "./modules/plans/plans.route";
import logsRoutes from "./modules/logs/logs.route";
import foodsRoutes from "./modules/foods/foods.route";
import weighInsRoutes from "./modules/weighins/weighins.route";
import privacyRoutes from "./modules/privacy/privacy.route";
import syncRoutes from "./modules/sync/sync.route";

const API_PREFIX = "/v1";

export async function buildApp(
  options: FastifyServerOptions = {},
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? loggerOptions(),
    // Behind a proxy the client IP comes from the forwarded header, and the
    // per-IP rate limiter is worthless without it.
    trustProxy: true,
    // Nothing this API accepts is large — the biggest body is a profile or a
    // food log. Fastify defaults to 1 MB, which is far more room than any
    // route needs and more than zod should be asked to walk: the version we
    // are on can exhaust memory validating an oversized constrained
    // collection (GHSA-mrhx-c7xc-m3w5, fixed in zod 4). 64 KB keeps that
    // bounded without refusing anything real.
    bodyLimit: 64 * 1024,
    ...options,
  });

  await app.register(errorHandlerPlugin);
  await app.register(sensible);
  await app.register(prismaPlugin);
  await app.register(securityPlugin);
  await app.register(authPlugin);
  await app.register(idempotencyPlugin);

  // Probes sit outside the versioned prefix: they are about the process, not
  // the API contract.
  await app.register(healthRoutes);

  await app.register(authRoutes, { prefix: `${API_PREFIX}/auth` });
  await app.register(onboardingRoutes, { prefix: `${API_PREFIX}/onboarding` });
  await app.register(profileRoutes, { prefix: `${API_PREFIX}/profile` });
  await app.register(targetsRoutes, { prefix: `${API_PREFIX}/targets` });
  await app.register(plansRoutes, { prefix: `${API_PREFIX}/plans` });
  await app.register(logsRoutes, { prefix: `${API_PREFIX}/logs` });
  await app.register(foodsRoutes, { prefix: `${API_PREFIX}/foods` });
  await app.register(weighInsRoutes, { prefix: `${API_PREFIX}/weigh-ins` });
  await app.register(privacyRoutes, { prefix: `${API_PREFIX}/privacy` });
  await app.register(syncRoutes, { prefix: `${API_PREFIX}/sync` });

  return app;
}
