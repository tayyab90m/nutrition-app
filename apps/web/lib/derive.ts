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
  solveAllTiers,
  type BmiClass,
  type DayPlan,
  type Profile,
  type SafetyAssessment,
  type Targets,
  type Tier,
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
  plans?: Record<Tier, DayPlan>;
  /** Set when no plan could be built under the user's rules. */
  planProblem?: string;
}

/**
 * Everything the UI shows about a person, computed from the engine on the
 * client. No API call, so this works offline and on the first paint.
 */
export function derive(
  draft: Draft,
  options: { seed: string; excludedRecipeIds: string[] },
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
    const plans = solveAllTiers({
      pool: recipesForRegion(region.code),
      targets,
      region: region.code,
      dietary,
      dailyBudget: draft.dailyBudget,
      seed: options.seed,
    });
    return { ...shared, targets, plans };
  } catch (error) {
    const problem =
      error instanceof NoFeasiblePlanError
        ? `I don't have enough ${region.name} recipes for those rules yet — especially ${error.slot}. Try loosening one restriction, or help us add dishes.`
        : "Something went wrong building your plans.";
    return { ...shared, targets, planProblem: problem };
  }
}

export function useDerived(): Derived {
  const draft = useDraft();
  const seed = useStore((s) => s.seed);
  const excludedRecipeIds = useStore((s) => s.excludedRecipeIds);

  return useMemo(
    () => derive(draft, { seed, excludedRecipeIds }),
    // The draft is rebuilt on every render, so depend on its contents.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(draft), seed, excludedRecipeIds.join(",")],
  );
}
