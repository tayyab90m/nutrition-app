import type { FastifyInstance } from "fastify";
import { assessSafety } from "@nutrifree/engine";
import { NotFoundError } from "../../utils/errors";
import {
  profileBodySchema,
  toEngineProfile,
  type ProfileBody,
  type ProfilePatch,
} from "./profile.schema";

export function buildProfileService(fastify: FastifyInstance) {
  const { prisma } = fastify;

  async function get(userId: string) {
    const profile = await prisma.profile.findUnique({ where: { userId } });
    if (!profile) {
      throw new NotFoundError("No profile yet", "no-profile");
    }
    return profile;
  }

  async function getOrNull(userId: string) {
    return prisma.profile.findUnique({ where: { userId } });
  }

  /** Create or replace the user's profile. One current profile per user. */
  async function upsert(userId: string, body: ProfileBody) {
    const data = {
      heightCm: body.heightCm,
      weightKg: body.weightKg,
      age: body.age,
      sex: body.sex,
      activity: body.activity,
      goal: body.goal,
      bodyFatPct: body.bodyFatPct ?? null,
      pregnantOrBreastfeeding: body.pregnantOrBreastfeeding ?? false,
      eatingDisorderHistory: body.eatingDisorderHistory ?? false,
      diabetic: body.diabetic ?? false,
      halal: body.halal ?? false,
      vegetarian: body.vegetarian ?? false,
      vegan: body.vegan ?? false,
      allergies: body.allergies ?? [],
      excludedRecipeIds: body.excludedRecipeIds ?? [],
      region: body.region ?? "PK",
      dailyBudget: body.dailyBudget ?? null,
    };
    return prisma.profile.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  }

  async function patch(userId: string, body: ProfilePatch) {
    const current = await get(userId);
    const merged = profileBodySchema.parse({
      heightCm: body.heightCm ?? current.heightCm,
      weightKg: body.weightKg ?? current.weightKg,
      age: body.age ?? current.age,
      sex: body.sex ?? current.sex,
      activity: body.activity ?? current.activity,
      goal: body.goal ?? current.goal,
      bodyFatPct: body.bodyFatPct ?? current.bodyFatPct ?? undefined,
      pregnantOrBreastfeeding:
        body.pregnantOrBreastfeeding ?? current.pregnantOrBreastfeeding,
      eatingDisorderHistory:
        body.eatingDisorderHistory ?? current.eatingDisorderHistory,
      diabetic: body.diabetic ?? current.diabetic,
      halal: body.halal ?? current.halal,
      vegetarian: body.vegetarian ?? current.vegetarian,
      vegan: body.vegan ?? current.vegan,
      allergies: body.allergies ?? current.allergies,
      excludedRecipeIds: body.excludedRecipeIds ?? current.excludedRecipeIds,
      region: body.region ?? current.region,
      dailyBudget: body.dailyBudget ?? current.dailyBudget ?? undefined,
    });
    return upsert(userId, merged);
  }

  /** The engine's own read on the profile, never this API's opinion of it. */
  function safety(row: Awaited<ReturnType<typeof get>>) {
    return assessSafety(toEngineProfile(row));
  }

  return { get, getOrNull, upsert, patch, safety };
}
