import type { BmiClass, Profile, Sex } from "./types";

/** Mifflin-St Jeor: BMR = 10·w + 6.25·h − 5·age + s (s = +5 male / −161 female). */
export function mifflinStJeor(input: {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
}): number {
  const s = input.sex === "male" ? 5 : -161;
  return 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age + s;
}

/** Katch-McArdle: BMR = 370 + 21.6 · lean mass (kg). Used when body fat is known. */
export function katchMcArdle(leanMassKg: number): number {
  return 370 + 21.6 * leanMassKg;
}

export function leanMassKg(weightKg: number, bodyFatPct: number): number {
  return weightKg * (1 - bodyFatPct / 100);
}

export function bmi(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  return weightKg / (heightM * heightM);
}

export function classifyBmi(value: number): BmiClass {
  if (value < 18.5) return "underweight";
  if (value < 25) return "healthy";
  if (value < 30) return "overweight";
  if (value < 35) return "obese-1";
  if (value < 40) return "obese-2";
  return "obese-3";
}

/**
 * Deurenberg body-fat estimate from BMI, age and sex. Population-level only —
 * always surfaced as a range, never as a measurement (PLAN.md §4).
 */
export function estimateBodyFatPct(profile: {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
}): { min: number; max: number; mid: number } {
  const value = bmi(profile.weightKg, profile.heightCm);
  const sexTerm = profile.sex === "male" ? 10.8 : 0;
  const mid = 1.2 * value + 0.23 * profile.age - sexTerm - 5.4;
  const clamped = Math.max(3, mid);
  // ±9% relative error is the honest band reported for image/BMI estimators.
  return {
    min: round1(Math.max(3, clamped * 0.91)),
    max: round1(clamped * 1.09),
    mid: round1(clamped),
  };
}

/** Healthy weight range for a height, from the 18.5–24.9 BMI band. */
export function healthyWeightRangeKg(heightCm: number): {
  min: number;
  max: number;
} {
  const heightM = heightCm / 100;
  return {
    min: round1(18.5 * heightM * heightM),
    max: round1(24.9 * heightM * heightM),
  };
}

export function waistToHeightRatio(waistCm: number, heightCm: number): number {
  return waistCm / heightCm;
}

/** BMR via the best equation the profile supports. */
export function restingEnergy(profile: Profile): {
  bmr: number;
  formula: "mifflin-st-jeor" | "katch-mcardle";
} {
  if (profile.bodyFatPct !== undefined && profile.bodyFatPct > 0) {
    return {
      bmr: katchMcArdle(leanMassKg(profile.weightKg, profile.bodyFatPct)),
      formula: "katch-mcardle",
    };
  }
  return { bmr: mifflinStJeor(profile), formula: "mifflin-st-jeor" };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Centimetres as feet and inches.
 *
 * Shown beside the cm figure during onboarding: plenty of people know their
 * height in one unit and not the other, and a number you cannot picture is a
 * number you cannot sanity-check. Rounds to the nearest inch and carries 12
 * inches into a foot, so 182.9 cm reads 6'0" and never 5'12".
 */
export function cmToFeetInches(heightCm: number): {
  feet: number;
  inches: number;
} {
  const totalInches = Math.round(heightCm / 2.54);
  return { feet: Math.floor(totalInches / 12), inches: totalInches % 12 };
}

/** The same, as the string the UI shows: `5'7"`. */
export function formatFeetInches(heightCm: number): string {
  const { feet, inches } = cmToFeetInches(heightCm);
  return `${feet}'${inches}"`;
}
