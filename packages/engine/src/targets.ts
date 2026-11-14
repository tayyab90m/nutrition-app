import { ACTIVITY_MULTIPLIERS, tdee } from "./activity";
import { bmi, healthyWeightRangeKg, restingEnergy } from "./body";
import type { Goal, Macros, Profile, Sex, Targets } from "./types";

/** Calorie floors from CLAUDE.md. Never prescribe below these. */
export const KCAL_FLOOR: Record<Sex, number> = { female: 1200, male: 1500 };

/** Midpoints of the PLAN.md §5 ranges, so output is deterministic. */
export const GOAL_KCAL_ADJUSTMENT: Record<Goal, number> = {
  lose: -0.175, // TDEE − 15–20%
  gain: 0.125, // TDEE + 10–15%
  shape: 0, // recomp at maintenance...
  maintain: 0,
};

/** Extra cut for recomp when body fat is high (PLAN.md §5). */
const SHAPE_HIGH_BF_ADJUSTMENT = -0.075;
const HIGH_BF_THRESHOLD: Record<Sex, number> = { male: 20, female: 28 };

export const PROTEIN_G_PER_KG: Record<Goal, number> = {
  lose: 2.0, // 1.8–2.2
  gain: 1.8, // 1.6–2.0
  shape: 2.2, // 2.0–2.4
  maintain: 1.5, // 1.4–1.6
};

export const FAT_PCT_OF_KCAL: Record<Goal, number> = {
  lose: 0.25,
  gain: 0.275, // 25–30%
  shape: 0.25,
  maintain: 0.3,
};

const KCAL_PER_G = { protein: 4, fat: 9, carb: 4 } as const;

const FIBRE_G_PER_1000_KCAL = 14;
const WATER_ML_PER_KG = 35;
export const SODIUM_MAX_MG = 2300;

/** Floors used when a high-protein target would squeeze carbs below zero. */
const MIN_CARBS_G = 50;
const FAT_FLOOR_G_PER_KG = 0.5;
const PROTEIN_FLOOR_G_PER_KG = 1.4;

/**
 * The single source of truth for a user's numbers.
 *
 * Deterministic and side-effect free: same profile in, same targets out.
 * The LLM never computes these — it only phrases them (CLAUDE.md).
 */
export function computeTargets(profile: Profile): Targets {
  const { bmr, formula } = restingEnergy(profile);
  const maintenance = tdee(bmr, profile.activity);
  const adjustment = kcalAdjustmentFor(profile);

  const unflooredKcal = maintenance * (1 + adjustment);
  const floor = KCAL_FLOOR[profile.sex];
  const flooredToMinimum = unflooredKcal < floor;
  const kcal = roundTo(Math.max(unflooredKcal, floor), 10);

  const macros = splitMacros(kcal, profile);

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(maintenance),
    kcal,
    ...macros,
    fibreG: Math.round((kcal / 1000) * FIBRE_G_PER_1000_KCAL),
    waterMl: roundTo(profile.weightKg * WATER_ML_PER_KG, 50),
    sodiumMaxMg: SODIUM_MAX_MG,
    flooredToMinimum,
    bmrFormula: formula,
    paceKgPerWeek: paceFor(profile),
    explanations: explain(profile, {
      bmr,
      maintenance,
      kcal,
      adjustment,
      macros,
      flooredToMinimum,
    }),
  };
}

function kcalAdjustmentFor(profile: Profile): number {
  if (profile.goal !== "shape") return GOAL_KCAL_ADJUSTMENT[profile.goal];
  const bodyFat = profile.bodyFatPct;
  const isHighBodyFat =
    bodyFat !== undefined && bodyFat > HIGH_BF_THRESHOLD[profile.sex];
  return isHighBodyFat ? SHAPE_HIGH_BF_ADJUSTMENT : 0;
}

/**
 * Protein scales with body weight, except above BMI 30 where we use adjusted
 * body weight (healthy max + 25% of the excess) so targets stay achievable.
 */
export function proteinReferenceWeightKg(profile: Profile): number {
  if (bmi(profile.weightKg, profile.heightCm) <= 30) return profile.weightKg;
  const healthyMax = healthyWeightRangeKg(profile.heightCm).max;
  return healthyMax + 0.25 * (profile.weightKg - healthyMax);
}

export function splitMacros(kcal: number, profile: Profile): Macros {
  const referenceWeight = proteinReferenceWeightKg(profile);
  let proteinG = Math.round(PROTEIN_G_PER_KG[profile.goal] * referenceWeight);
  let fatG = Math.round(
    (kcal * FAT_PCT_OF_KCAL[profile.goal]) / KCAL_PER_G.fat,
  );

  let carbsG = carbsFrom(kcal, proteinG, fatG);

  // Make room for a workable amount of carbs: fat gives way first, then protein.
  if (carbsG < MIN_CARBS_G) {
    const fatFloor = Math.round(FAT_FLOOR_G_PER_KG * profile.weightKg);
    while (carbsG < MIN_CARBS_G && fatG > fatFloor) {
      fatG -= 1;
      carbsG = carbsFrom(kcal, proteinG, fatG);
    }
    const proteinFloor = Math.round(PROTEIN_FLOOR_G_PER_KG * referenceWeight);
    while (carbsG < MIN_CARBS_G && proteinG > proteinFloor) {
      proteinG -= 1;
      carbsG = carbsFrom(kcal, proteinG, fatG);
    }
  }

  return { proteinG, fatG, carbsG: Math.max(0, carbsG) };
}

function carbsFrom(kcal: number, proteinG: number, fatG: number): number {
  const remaining =
    kcal - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat;
  return Math.round(remaining / KCAL_PER_G.carb);
}

export function kcalOfMacros(macros: Macros): number {
  return (
    macros.proteinG * KCAL_PER_G.protein +
    macros.fatG * KCAL_PER_G.fat +
    macros.carbsG * KCAL_PER_G.carb
  );
}

function paceFor(profile: Profile): { min: number; max: number } {
  switch (profile.goal) {
    case "lose":
      // 0.5–1% of body weight per week.
      return {
        min: round2(profile.weightKg * 0.005),
        max: round2(profile.weightKg * 0.01),
      };
    case "gain":
      return { min: 0.25, max: 0.5 };
    case "shape":
      return { min: 0, max: 0.25 };
    case "maintain":
      return { min: 0, max: 0 };
  }
}

/**
 * Weekly check (PLAN.md §5): if the 7-day trend is off by more than half the
 * target pace, move calories by 100–150. Returns the new calorie figure.
 */
export function adaptKcal(input: {
  currentKcal: number;
  goal: Goal;
  /** Observed change from the 7-day weight average, in kg. Negative = lost. */
  observedWeeklyChangeKg: number;
  paceKgPerWeek: { min: number; max: number };
  sex: Sex;
}): { kcal: number; deltaKcal: number; reason: string } {
  const { currentKcal, goal, observedWeeklyChangeKg, paceKgPerWeek } = input;
  const targetChange =
    goal === "lose"
      ? -midpoint(paceKgPerWeek)
      : goal === "gain"
        ? midpoint(paceKgPerWeek)
        : 0;

  const tolerance = Math.max(Math.abs(targetChange) * 0.5, 0.2);
  const gap = observedWeeklyChangeKg - targetChange;

  if (Math.abs(gap) <= tolerance) {
    return {
      kcal: currentKcal,
      deltaKcal: 0,
      reason: "You're on pace. Calories stay the same this week.",
    };
  }

  // Losing slower than planned (gap > 0) → eat less. Faster → eat more.
  const step = Math.abs(gap) > tolerance * 2 ? 150 : 100;
  const delta = gap > 0 ? -step : step;
  const floor = KCAL_FLOOR[input.sex];
  const next = Math.max(currentKcal + delta, floor);
  const appliedDelta = next - currentKcal;

  return {
    kcal: next,
    deltaKcal: appliedDelta,
    reason:
      appliedDelta === 0
        ? "You're already at the lowest calories I'll set. Let's look at activity and sleep instead."
        : appliedDelta < 0
          ? `Your 7-day average moved ${fmtKg(observedWeeklyChangeKg)}, slower than planned, so I'm taking ${Math.abs(appliedDelta)} kcal off.`
          : `Your 7-day average moved ${fmtKg(observedWeeklyChangeKg)}, faster than planned, so I'm adding ${appliedDelta} kcal.`,
  };
}

function explain(
  profile: Profile,
  computed: {
    bmr: number;
    maintenance: number;
    kcal: number;
    adjustment: number;
    macros: Macros;
    flooredToMinimum: boolean;
  },
): Record<string, string> {
  const pct = Math.round(Math.abs(computed.adjustment) * 100);
  const direction = computed.adjustment < 0 ? "below" : "above";
  return {
    bmr: `${Math.round(computed.bmr)} kcal is what your body burns at complete rest, from your height, weight, age and sex.`,
    tdee: `${Math.round(computed.maintenance)} kcal is your resting burn multiplied by ${ACTIVITY_MULTIPLIERS[profile.activity]} for your activity level. Eat this to stay the same.`,
    kcal: computed.flooredToMinimum
      ? `${computed.kcal} kcal is the lowest I'll set for you. A bigger cut costs you muscle and energy, not fat.`
      : computed.adjustment === 0
        ? `${computed.kcal} kcal keeps your weight steady while you change your shape through training.`
        : `${computed.kcal} kcal is ${pct}% ${direction} maintenance — enough to move, small enough to keep up.`,
    proteinG: `${computed.macros.proteinG} g protein protects muscle while your weight changes. Spread it over 3–5 meals.`,
    fatG: `${computed.macros.fatG} g fat covers hormones and vitamin absorption.`,
    carbsG: `${computed.macros.carbsG} g carbs is what's left of your calories. This is your training fuel.`,
    fibreG: `Fibre keeps you full and your gut happy: 14 g per 1,000 kcal.`,
    waterMl: `Water: about 35 ml per kg of body weight, more when it's hot or you train hard.`,
  };
}

function midpoint(range: { min: number; max: number }): number {
  return (range.min + range.max) / 2;
}

function fmtKg(kg: number): string {
  return `${kg > 0 ? "+" : ""}${round2(kg)} kg`;
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Rebuild a full `Targets` around a calorie figure that `adaptKcal` changed.
 *
 * The weekly check only moves calories; everything that follows from calories
 * — the macro split and the fibre target — has to move with it. Callers must
 * not do that arithmetic themselves: the server and the offline client both
 * come here, so a target recorded after an adaptation is still an engine
 * number and still matches what the client would show.
 */
export function targetsForKcal(profile: Profile, kcal: number): Targets {
  const base = computeTargets(profile);
  const floor = KCAL_FLOOR[profile.sex];
  const applied = roundTo(Math.max(kcal, floor), 10);
  const macros = splitMacros(applied, profile);

  return {
    ...base,
    kcal: applied,
    ...macros,
    fibreG: Math.round((applied / 1000) * FIBRE_G_PER_1000_KCAL),
    flooredToMinimum: kcal < floor || base.flooredToMinimum,
  };
}
