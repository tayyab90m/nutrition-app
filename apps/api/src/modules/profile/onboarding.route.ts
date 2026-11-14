import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { MEDICAL_DISCLAIMER } from "@nutrifree/engine";
import { REGIONS } from "@nutrifree/data";
import { buildProfileService } from "./profile.service";
import {
  profileBodySchema,
  toPublicProfile,
  profilePatchSchema,
} from "./profile.schema";
import { buildTargetsService } from "../targets/targets.service";
import { toPublicTarget } from "../targets/targets.service";

/**
 * Onboarding itself is a scripted state machine on the client (CLAUDE.md:
 * phase 1 uses no LLM), and it has to keep working with no account and no
 * network. So the server does not own the script — it validates an answer and
 * says what it still needs, and `complete` writes the whole thing down.
 */
const REQUIRED_FIELDS = [
  "heightCm",
  "weightKg",
  "age",
  "sex",
  "activity",
  "goal",
] as const;

const stepBodySchema = z.object({
  answers: profilePatchSchema,
});

export default async function onboardingRoutes(fastify: FastifyInstance) {
  const profiles = buildProfileService(fastify);
  const targets = buildTargetsService(fastify);

  fastify.get("/regions", async (_request, reply) => {
    return reply.send({ regions: Object.values(REGIONS) });
  });

  fastify.post(
    "/step",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const body = stepBodySchema.parse(request.body);
      const current = await profiles.getOrNull(request.auth!.userId);
      const known = new Set<string>(
        current ? REQUIRED_FIELDS : Object.keys(body.answers),
      );
      if (!current) {
        for (const key of Object.keys(body.answers)) known.add(key);
      }
      const missing = REQUIRED_FIELDS.filter((field) => !known.has(field));

      return reply.send({
        accepted: body.answers,
        missing,
        complete: missing.length === 0,
      });
    },
  );

  fastify.post(
    "/complete",
    { preHandler: [fastify.authenticate, fastify.idempotent] },
    async (request, reply) => {
      const body = profileBodySchema.parse(request.body);
      const userId = request.auth!.userId;

      const row = await profiles.upsert(userId, body);
      const safety = profiles.safety(row);

      // When the rails are up we stop at the profile: no numbers computed, no
      // numbers stored, and the client shows the professional-help card.
      if (safety.blockPrescription) {
        return reply.code(201).send({
          profile: toPublicProfile(row),
          safety,
          target: null,
          disclaimer: MEDICAL_DISCLAIMER,
        });
      }

      const computed = await targets.compute(userId);
      return reply.code(201).send({
        profile: toPublicProfile(row),
        safety: computed.safety,
        target: computed.stored ? toPublicTarget(computed.stored) : null,
        targets: computed.targets,
        disclaimer: MEDICAL_DISCLAIMER,
      });
    },
  );
}
