"use client";

import { recipesForRegion, regionOf, type Region } from "@nutrifree/data";
import {
  assessSafety,
  bmi as bmiOf,
  classifyBmi,
  computeTargets,
  estimateBodyFatPct,
  healthyWeightRangeKg,
  NoFeasiblePlanError,
  solveDayPlan,
  THREE_MEAL_SHARE,
  type BmiClass,
  type DayPlan,
  type Profile,
  type SafetyAssessment,
  type Targets,
} from "@nutrifree/engine";
import { useMemo } from "react";
import { profileOf, type Draft } from "./onboarding";
import { useDraft, useStore } from "./store";

export interface Derived {
  region: Region;
  profile?: Profile;
  safety?: SafetyAssessment;
  /** Undefined when the safety rails block prescribing numbers. */
  targets?: Targets;
  bmi?: number;
  bmiClass?: BmiClass;
  bodyFat?: { min: number; max: number; mid: number };
  healthyWeight?: { min: number; max: number };
  /** Breakfast, lunch and dinner for today. */
  day?: DayPlan;
  /** Set when no meals could be found under the user's rules. */
  mealProblem?: string;
}

/**
 * Everything the UI shows about a person, computed from the engine on the
 * client. No API call, so this works offline and on the first paint.
 */
export function derive(
  draft: Draft,
  options: {
    seed: string;
    excludedRecipeIds: string[];
    dayNonce: number;
    recentBySlot: Record<string, string[]>;
  },
): Derived {
  const region = regionOf(draft.region);
  const profile = profileOf(draft);
  if (!profile) return { region };

  const safety = assessSafety(profile);
  const bmi = bmiOf(profile.weightKg, profile.heightCm);
  const shared: Derived = {
    region,
    profile,
    safety,
    bmi,
    bmiClass: classifyBmi(bmi),
    bodyFat: estimateBodyFatPct(profile),
    healthyWeight: healthyWeightRangeKg(profile.heightCm),
  };

  // CLAUDE.md: when a safety rail trips, stop prescribing numbers entirely.
  if (safety.blockPrescription) return shared;

  const targets = computeTargets(profile);
  const dietary = {
    ...profile.dietary,
    excludedRecipeIds: options.excludedRecipeIds,
  };

  try {
    // No tier and no budget: meals are chosen for the body and the goal, and
    // every dish the user can eat competes on nutrition alone.
    const day = solveDayPlan({
      pool: recipesForRegion(region.code),
      targets,
      region: region.code,
      dietary,
      // "Not this one" rotates the slot forward instead of losing the dish.
      avoidBySlot: options.recentBySlot,
      slots: THREE_MEAL_SHARE,
      seed: `${options.seed}|${options.dayNonce}`,
    });
    return { ...shared, targets, day };
  } catch (error) {
    const problem =
      error instanceof NoFeasiblePlanError
        ? `I've run out of ${region.name} dishes that fit your rules — there's nothing left for ${error.slot}. Put a skipped meal back, or loosen one restriction.`
        : "Something went wrong picking your meals.";
    return { ...shared, targets, mealProblem: problem };
  }
}

export function useDerived(): Derived {
  const draft = useDraft();
  const seed = useStore((s) => s.seed);
  const excludedRecipeIds = useStore((s) => s.excludedRecipeIds);
  const recentBySlot = useStore((s) => s.recentBySlot);
  const dayNonce = useStore((s) => s.dayNonce);

  return useMemo(
    () => derive(draft, { seed, excludedRecipeIds, dayNonce, recentBySlot }),
    // The draft is rebuilt on every render, so depend on its contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      JSON.stringify(draft),
      seed,
      excludedRecipeIds.join(","),
      dayNonce,
      // A stable string, not the object: the selector hands back a new
      // reference on every swap and this memo must key off the contents
      // (CLAUDE.md on stable snapshots).
      JSON.stringify(recentBySlot),
    ],
  );
}
