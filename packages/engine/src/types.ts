/**
 * Shared domain types for the NutriFree engine.
 *
 * This package is pure TypeScript: no I/O, no framework imports, no `any`.
 * It is consumed by `apps/web` (so the client can compute targets offline)
 * and later by `apps/api` (so the server can recompute weekly).
 */

export type Sex = "male" | "female";

export type ActivityLevel =
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "athlete";

export type Goal = "lose" | "gain" | "shape" | "maintain";

export type Tier = "economic" | "medium" | "premium";

export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

/** Dietary rules the solver must respect. Hard constraints, never "preferences". */
export interface DietaryRules {
  halal?: boolean;
  vegetarian?: boolean;
  vegan?: boolean;
  /** Free-form allergen tags, matched against recipe `allergens`. */
  allergies?: string[];
  /** Recipe ids the user has rejected. */
  excludedRecipeIds?: string[];
}

/** Everything the engine needs to know about a person. Units are explicit. */
export interface Profile {
  heightCm: number;
  weightKg: number;
  age: number;
  sex: Sex;
  activity: ActivityLevel;
  goal: Goal;
  /** Optional measured/estimated body fat percentage (enables Katch-McArdle). */
  bodyFatPct?: number;
  /** Flags that trigger the safety rails in `assessSafety`. */
  pregnantOrBreastfeeding?: boolean;
  eatingDisorderHistory?: boolean;
  diabetic?: boolean;
  dietary?: DietaryRules;
}

export interface Macros {
  proteinG: number;
  fatG: number;
  carbsG: number;
}

export interface Targets extends Macros {
  bmr: number;
  tdee: number;
  kcal: number;
  fibreG: number;
  waterMl: number;
  sodiumMaxMg: number;
  /** True when the calorie floor (1,200 F / 1,500 M) clamped the deficit. */
  flooredToMinimum: boolean;
  /** Which BMR equation produced `bmr`. */
  bmrFormula: "mifflin-st-jeor" | "katch-mcardle";
  /** Expected healthy weight change per week, as a range in kg. */
  paceKgPerWeek: { min: number; max: number };
  /** One-line, plain-language reasons, keyed for tap-to-explain in the UI. */
  explanations: Record<string, string>;
}

export type BmiClass =
  | "underweight"
  | "healthy"
  | "overweight"
  | "obese-1"
  | "obese-2"
  | "obese-3";
