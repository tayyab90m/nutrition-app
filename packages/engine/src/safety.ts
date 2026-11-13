import { bmi } from "./body.js";
import type { Profile } from "./types.js";

export type SafetyReasonCode =
  | "under-18"
  | "pregnancy"
  | "eating-disorder-history"
  | "bmi-below-17"
  | "diabetes"
  | "bmi-above-40"
  | "implausible-input";

export interface SafetyReason {
  code: SafetyReasonCode;
  /** Warm, non-shaming copy shown to the user. */
  message: string;
}

export interface SafetyAssessment {
  /**
   * When true the engine must not prescribe calorie or macro numbers.
   * The UI shows guidance and a "see a professional" card instead.
   */
  blockPrescription: boolean;
  reasons: SafetyReason[];
  /** Advisory notes that do not block numbers. */
  notes: SafetyReason[];
}

/**
 * PLAN.md §6: under 18, pregnant/breastfeeding, diabetic, ED history, BMI < 17
 * → stop prescribing numbers and recommend a professional.
 */
export function assessSafety(profile: Profile): SafetyAssessment {
  const reasons: SafetyReason[] = [];
  const notes: SafetyReason[] = [];
  const value = bmi(profile.weightKg, profile.heightCm);

  if (profile.age < 18) {
    reasons.push({
      code: "under-18",
      message:
        "You're under 18, so your body is still growing. Calorie targets for adults don't fit you. A doctor or a registered dietitian can set this up safely.",
    });
  }
  if (profile.pregnantOrBreastfeeding) {
    reasons.push({
      code: "pregnancy",
      message:
        "Pregnancy and breastfeeding change your needs week by week. Please get your targets from your midwife or doctor.",
    });
  }
  if (profile.eatingDisorderHistory) {
    reasons.push({
      code: "eating-disorder-history",
      message:
        "You told us you've struggled with eating in the past. Counting calories can make that harder, so I won't set numbers. Support is worth more than a target here.",
    });
  }
  if (value < 17) {
    reasons.push({
      code: "bmi-below-17",
      message:
        "At your height and weight you're well under a healthy range. Gaining weight is the right move, but it should be supervised by a professional.",
    });
  }
  if (profile.diabetic) {
    reasons.push({
      code: "diabetes",
      message:
        "With diabetes, carbohydrate amounts interact with your medication. Your doctor or dietitian needs to sign off on any plan.",
    });
  }

  if (!isPlausible(profile)) {
    reasons.push({
      code: "implausible-input",
      message:
        "Those numbers look off to me. Let's double-check your height, weight and age before I work anything out.",
    });
  }

  if (value >= 40 && reasons.length === 0) {
    notes.push({
      code: "bmi-above-40",
      message:
        "Your BMI is above 40. The plan below is a safe starting point, and it's worth having a doctor in your corner too.",
    });
  }

  return { blockPrescription: reasons.length > 0, reasons, notes };
}

function isPlausible(profile: Profile): boolean {
  return (
    profile.heightCm >= 100 &&
    profile.heightCm <= 250 &&
    profile.weightKg >= 25 &&
    profile.weightKg <= 400 &&
    profile.age >= 5 &&
    profile.age <= 110
  );
}

export const MEDICAL_DISCLAIMER =
  "NutriFree gives general nutrition information, not medical advice. Talk to a doctor about medical conditions, pregnancy, or if you're under 18.";
