import { z } from "zod";
import type { Profile as EngineProfile } from "@nutrifree/engine";
import type { Profile as ProfileRow } from "@nutrifree/db";

/**
 * Plausibility bounds only. The engine owns what is *safe* (`assessSafety`);
 * these bounds exist so a typo cannot reach the maths at all.
 */
export const profileBodySchema = z.object({
  heightCm: z.number().min(80).max(260),
  weightKg: z.number().min(25).max(400),
  age: z.number().int().min(10).max(120),
  sex: z.enum(["male", "female"]),
  activity: z.enum(["sedentary", "light", "moderate", "active", "athlete"]),
  goal: z.enum(["lose", "gain", "shape", "maintain"]),
  bodyFatPct: z.number().min(3).max(70).optional(),
  pregnantOrBreastfeeding: z.boolean().optional(),
  eatingDisorderHistory: z.boolean().optional(),
  diabetic: z.boolean().optional(),
  halal: z.boolean().optional(),
  vegetarian: z.boolean().optional(),
  vegan: z.boolean().optional(),
  allergies: z.array(z.string().min(1).max(64)).max(32).optional(),
  excludedRecipeIds: z.array(z.string().min(1).max(64)).max(256).optional(),
  region: z.string().length(2).optional(),
  dailyBudget: z.number().positive().max(100000).optional(),
});
export type ProfileBody = z.infer<typeof profileBodySchema>;

export const profilePatchSchema = profileBodySchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "Provide at least one field to change" },
);
export type ProfilePatch = z.infer<typeof profilePatchSchema>;

/**
 * The one place a stored row becomes the engine's `Profile`. Every calculation
 * in this API goes through this function, so there is a single definition of
 * what the engine is being asked about.
 */
export function toEngineProfile(row: ProfileRow): EngineProfile {
  return {
    heightCm: row.heightCm,
    weightKg: row.weightKg,
    age: row.age,
    sex: row.sex,
    activity: row.activity,
    goal: row.goal,
    ...(row.bodyFatPct !== null ? { bodyFatPct: row.bodyFatPct } : {}),
    pregnantOrBreastfeeding: row.pregnantOrBreastfeeding,
    eatingDisorderHistory: row.eatingDisorderHistory,
    diabetic: row.diabetic,
    dietary: {
      halal: row.halal,
      vegetarian: row.vegetarian,
      vegan: row.vegan,
      allergies: row.allergies,
      excludedRecipeIds: row.excludedRecipeIds,
    },
  };
}

export function toPublicProfile(row: ProfileRow) {
  return {
    heightCm: row.heightCm,
    weightKg: row.weightKg,
    age: row.age,
    sex: row.sex,
    activity: row.activity,
    goal: row.goal,
    bodyFatPct: row.bodyFatPct,
    pregnantOrBreastfeeding: row.pregnantOrBreastfeeding,
    eatingDisorderHistory: row.eatingDisorderHistory,
    diabetic: row.diabetic,
    halal: row.halal,
    vegetarian: row.vegetarian,
    vegan: row.vegan,
    allergies: row.allergies,
    excludedRecipeIds: row.excludedRecipeIds,
    region: row.region,
    dailyBudget: row.dailyBudget,
    updatedAt: row.updatedAt.toISOString(),
  };
}
