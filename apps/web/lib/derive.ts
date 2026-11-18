"use client";

import {
  countryOf,
  poolRegionFor,
  recipesForCountry,
} from "@nutrifree/data";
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
  type Tier,
} from "@nutrifree/engine";
import { useMemo } from "react";
import { profileOf, type Draft } from "./onboarding";
import { useDraft, useStore } from "./store";
import { pricingRegionOf, TIERS } from "./tiers";

export interface Derived {
  region: ReturnType<typeof pricingRegionOf>;
  profile?: Profile;
  safety?: SafetyAssessment;
  /** Undefined when the safety rails block prescribing numbers. */
  targets?: Targets;
  bmi?: number;
  bmiClass?: BmiClass;
  bodyFat?: { min: number; max: number; mid: number };
  healthyWeight?: { min: number; max: number };
  /** All three price tiers that solved. */
  days?: Partial<Record<Tier, DayPlan>>;
  /** The currently selected tier's day. */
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
    tier: Tier;
  },
): Derived {
  const region = pricingRegionOf(draft.region);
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

  // AGENTS.md: when a safety rail trips, stop prescribing numbers entirely.
  if (safety.blockPrescription) return shared;

  const targets = computeTargets(profile);
  const dietary = {
    ...profile.dietary,
    excludedRecipeIds: options.excludedRecipeIds,
  };

  const solveOptions = {
    pool: recipesForCountry(draft.region),
    targets,
    region: poolRegionFor(draft.region),
    dietary,
    avoidBySlot: options.recentBySlot,
    slots: THREE_MEAL_SHARE,
    seed: `${options.seed}|${options.dayNonce}`,
    ...(draft.dailyBudget && draft.dailyBudget > 0
      ? { dailyBudget: draft.dailyBudget }
      : {}),
  };

  const days: Partial<Record<Tier, DayPlan>> = {};
  let lastProblem: string | undefined;

  for (const tier of TIERS) {
    try {
      days[tier] = solveDayPlan({ ...solveOptions, tier });
    } catch (error) {
      lastProblem =
        error instanceof NoFeasiblePlanError
          ? `I've run out of ${countryOf(draft.region).name} dishes that fit your rules — there's nothing left for ${error.slot}${error.tier ? ` on the ${error.tier} plan` : ""}. Put a skipped meal back, or loosen one restriction.`
          : "Something went wrong picking your meals.";
    }
  }

  const available = TIERS.filter((tier) => days[tier]);
  const fallback = available[0];
  if (!fallback) {
    return {
      ...shared,
      targets,
      mealProblem: lastProblem ?? "I couldn't pick your meals.",
    };
  }

  const selected = days[options.tier] ? options.tier : fallback;
  return { ...shared, targets, days, day: days[selected] };
}

export function useDerived(): Derived {
  const draft = useDraft();
  const seed = useStore((s) => s.seed);
  const excludedRecipeIds = useStore((s) => s.excludedRecipeIds);
  const recentBySlot = useStore((s) => s.recentBySlot);
  const dayNonce = useStore((s) => s.dayNonce);
  const tier = useStore((s) => s.tier);

  return useMemo(
    () =>
      derive(draft, {
        seed,
        excludedRecipeIds,
        dayNonce,
        recentBySlot,
        tier,
      }),
    [draft, seed, excludedRecipeIds, dayNonce, recentBySlot, tier],
  );
}
