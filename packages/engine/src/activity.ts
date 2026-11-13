import type { ActivityLevel } from "./types.js";

/** PLAN.md §5: TDEE = BMR × activity multiplier. */
export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: "Mostly sitting, little exercise",
  light: "Light movement or exercise 1–3 days a week",
  moderate: "Exercise 3–5 days a week",
  active: "Hard exercise 6–7 days a week",
  athlete: "Training twice a day or a physical job",
};

export function tdee(bmr: number, activity: ActivityLevel): number {
  return bmr * ACTIVITY_MULTIPLIERS[activity];
}
