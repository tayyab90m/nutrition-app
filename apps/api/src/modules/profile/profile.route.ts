import type { FastifyInstance } from "fastify";
import { MEDICAL_DISCLAIMER } from "@nutrifree/engine";
import { buildProfileService } from "./profile.service";
import {
  profileBodySchema,
  profilePatchSchema,
  toPublicProfile,
} from "./profile.schema";

export default async function profileRoutes(fastify: FastifyInstance) {
  const profiles = buildProfileService(fastify);
  const authenticated = { preHandler: [fastify.authenticate] };
  const write = { preHandler: [fastify.authenticate, fastify.idempotent] };

  fastify.get("/", authenticated, async (request, reply) => {
    const row = await profiles.get(request.auth!.userId);
    return reply.send({
      profile: toPublicProfile(row),
      safety: profiles.safety(row),
      disclaimer: MEDICAL_DISCLAIMER,
    });
  });

  fastify.put("/", write, async (request, reply) => {
    const body = profileBodySchema.parse(request.body);
    const row = await profiles.upsert(request.auth!.userId, body);
    return reply.send({
      profile: toPublicProfile(row),
      safety: profiles.safety(row),
      disclaimer: MEDICAL_DISCLAIMER,
    });
  });

  fastify.patch("/", write, async (request, reply) => {
    const body = profilePatchSchema.parse(request.body);
    const row = await profiles.patch(request.auth!.userId, body);
    return reply.send({
      profile: toPublicProfile(row),
      safety: profiles.safety(row),
      disclaimer: MEDICAL_DISCLAIMER,
    });
  });
}
