"use client";

import {
  countryOf,
  poolRegionFor,
  recipesForCountry,
  recipeById,
  recipeServingGrams,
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
  type BmiClass,
  type DayPlan,
  type MealSlot,
  type PlannedMeal,
  type Profile,
  type SafetyAssessment,
  type Targets,
  type Tier,
} from "@nutrifree/engine";
import { useEffect, useMemo } from "react";
import { profileOf, type Draft } from "./onboarding";
import { useDraft, useLogsForDate, useStore, useTodayIso, type AccountState, type FoodLogEntry, type MenuRecipes } from "./store";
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
    date?: string;
    logs?: FoodLogEntry[];
    previousMenus?: MenuRecipes;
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

  const fixedMeals: Partial<Record<MealSlot, PlannedMeal>> = {};
  for (const log of options.logs ?? []) {
    if (options.date && log.date !== options.date) continue;
    const entry = log.plannedMeal;
    if (!entry || fixedMeals[entry.slot]) continue;
    const recipe = entry.snapshot?.recipe ?? recipeById(entry.recipeId);
    if (!recipe) continue;
    const servings = Math.round(4 * log.grams / recipeServingGrams(recipe)) / 4;
    fixedMeals[entry.slot] = entry.snapshot ?? {
      slot: entry.slot,
      recipe,
      servings,
      kcal: log.kcal,
      proteinG: log.proteinG,
      fatG: log.fatG,
      carbsG: log.carbsG,
      cost: Math.round(recipe.costPerServing * servings * 100) / 100,
    };
  }

  const solveOptions = {
    pool: recipesForCountry(draft.region),
    targets,
    region: poolRegionFor(draft.region),
    dietary,
    avoidBySlot: options.recentBySlot,
    fixedMeals,
    seed: `${options.seed}|${options.date ?? ""}|${options.dayNonce}`,
    ...(draft.dailyBudget && draft.dailyBudget > 0
      ? { dailyBudget: draft.dailyBudget }
      : {}),
  };

  const days: Partial<Record<Tier, DayPlan>> = {};
  let lastProblem: string | undefined;

  for (const tier of TIERS) {
    try {
      const avoidBySlot = { ...solveOptions.avoidBySlot };
      for (const [slot, recipeId] of Object.entries(options.previousMenus?.[tier] ?? {})) {
        avoidBySlot[slot] = [...(avoidBySlot[slot] ?? []), recipeId];
      }
      days[tier] = solveDayPlan({ ...solveOptions, avoidBySlot, tier });
    } catch (error) {
      lastProblem =
        error instanceof NoFeasiblePlanError
          ? `I couldn’t find a ${error.slot} dish from ${countryOf(draft.region).name} that fits your food rules${error.tier ? ` on the ${error.tier} plan` : ""}. Restore a skipped dish or review your food preferences.`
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

export function previousMenusForDate(
  state: Pick<AccountState, "rotateMealsDaily" | "mealRotation">,
  date: string,
): MenuRecipes | undefined {
  const rotation = state.mealRotation;
  if (!state.rotateMealsDaily || !rotation || rotation.date > date) return undefined;
  return rotation.date === date ? rotation.previous : rotation.current;
}

export function useDerived(): Derived {
  const draft = useDraft();
  const date = useTodayIso();
  const logs = useLogsForDate(date);
  const seed = useStore((s) => s.seed);
  const excludedRecipeIds = useStore((s) => s.excludedRecipeIds);
  const recentBySlot = useStore((s) => s.recentBySlot);
  const dayNonce = useStore((s) => s.dayNonce);
  const tier = useStore((s) => s.tier);

  const previousMenus = useStore((s) => previousMenusForDate(s, date));
  const rotateMealsDaily = useStore((s) => s.rotateMealsDaily);
  const rememberDailyMenus = useStore((s) => s.rememberDailyMenus);

  const derived = useMemo(
    () =>
      derive(draft, {
        seed,
        date,
        logs,
        excludedRecipeIds,
        dayNonce,
        recentBySlot,
        tier,
        previousMenus,
      }),
    [draft, date, logs, seed, excludedRecipeIds, dayNonce, recentBySlot, tier, previousMenus],
  );

  useEffect(() => {
    if (!rotateMealsDaily || !derived.days) return;
    const recipes: MenuRecipes = {};
    for (const tier of TIERS) {
      const plan = derived.days[tier];
      if (plan) recipes[tier] = Object.fromEntries(plan.meals.map(({ slot, recipe }) => [slot, recipe.id]));
    }
    rememberDailyMenus(date, recipes);
  }, [date, derived.days, rememberDailyMenus, rotateMealsDaily]);

  return derived;
}
