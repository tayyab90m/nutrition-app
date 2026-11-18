import { describe, expect, it } from "vitest";
import {
  bmi,
  classifyBmi,
  cmToFeetInches,
  formatFeetInches,
  healthyWeightRangeKg,
  katchMcArdle,
  leanMassKg,
  mifflinStJeor,
  restingEnergy,
} from "./body";
import { ACTIVITY_MULTIPLIERS, tdee } from "./activity";
import type { Profile } from "./types";

describe("mifflinStJeor", () => {
  it("matches the hand-computed value for a 30y male, 78 kg, 172 cm", () => {
    // 10(78) + 6.25(172) − 5(30) + 5 = 780 + 1075 − 150 + 5 = 1710
    expect(
      mifflinStJeor({ weightKg: 78, heightCm: 172, age: 30, sex: "male" }),
    ).toBe(1710);
  });

  it("matches the hand-computed value for a 25y female, 60 kg, 160 cm", () => {
    // 600 + 1000 − 125 − 161 = 1314
    expect(
      mifflinStJeor({ weightKg: 60, heightCm: 160, age: 25, sex: "female" }),
    ).toBe(1314);
  });

  it("differs between sexes by exactly 166 kcal", () => {
    const shared = { weightKg: 70, heightCm: 170, age: 40 } as const;
    const male = mifflinStJeor({ ...shared, sex: "male" });
    const female = mifflinStJeor({ ...shared, sex: "female" });
    expect(male - female).toBe(166);
  });
});

describe("katchMcArdle", () => {
  it("matches the hand-computed value for 60 kg lean mass", () => {
    // 370 + 21.6(60) = 370 + 1296 = 1666
    expect(katchMcArdle(60)).toBe(1666);
  });

  it("derives lean mass from weight and body fat", () => {
    // 80 kg at 25% fat = 60 kg lean
    expect(leanMassKg(80, 25)).toBe(60);
  });
});

describe("restingEnergy", () => {
  const base: Profile = {
    heightCm: 180,
    weightKg: 80,
    age: 30,
    sex: "male",
    activity: "moderate",
    goal: "shape",
  };

  it("uses Mifflin-St Jeor when body fat is unknown", () => {
    const result = restingEnergy(base);
    expect(result.formula).toBe("mifflin-st-jeor");
    // 800 + 1125 − 150 + 5 = 1780
    expect(result.bmr).toBe(1780);
  });

  it("uses Katch-McArdle when body fat is known", () => {
    const result = restingEnergy({ ...base, bodyFatPct: 25 });
    expect(result.formula).toBe("katch-mcardle");
    expect(result.bmr).toBe(1666);
  });
});

describe("tdee", () => {
  it("multiplies BMR by the activity factor", () => {
    // 1710 × 1.55 = 2650.5
    expect(tdee(1710, "moderate")).toBeCloseTo(2650.5, 6);
  });

  it("uses the configured activity multipliers", () => {
    expect(ACTIVITY_MULTIPLIERS).toEqual({
      sedentary: 1.2,
      light: 1.375,
      moderate: 1.55,
      active: 1.725,
      athlete: 1.9,
    });
  });
});

describe("bmi", () => {
  it("matches the hand-computed value", () => {
    // 78 / 1.72² = 78 / 2.9584 = 26.366…
    expect(bmi(78, 172)).toBeCloseTo(26.37, 2);
  });

  it("classifies the WHO bands at their boundaries", () => {
    expect(classifyBmi(18.4)).toBe("underweight");
    expect(classifyBmi(18.5)).toBe("healthy");
    expect(classifyBmi(24.9)).toBe("healthy");
    expect(classifyBmi(25)).toBe("overweight");
    expect(classifyBmi(30)).toBe("obese-1");
    expect(classifyBmi(35)).toBe("obese-2");
    expect(classifyBmi(40)).toBe("obese-3");
  });

  it("derives the healthy weight range from the 18.5–24.9 band", () => {
    // 1.72²: 18.5 × 2.9584 = 54.73, 24.9 × 2.9584 = 73.66
    expect(healthyWeightRangeKg(172)).toEqual({ min: 54.7, max: 73.7 });
  });
});

describe("cmToFeetInches", () => {
  it("converts the heights the slider actually offers", () => {
    // Hand-computed: 170 / 2.54 = 66.9 in -> 67 in -> 5 ft 7 in.
    expect(cmToFeetInches(170)).toEqual({ feet: 5, inches: 7 });
    expect(cmToFeetInches(130)).toEqual({ feet: 4, inches: 3 });
    expect(cmToFeetInches(215)).toEqual({ feet: 7, inches: 1 });
  });

  it("carries 12 inches into a foot instead of reading 5'12\"", () => {
    // 182.9 cm is 71.99 in, which rounds to 72 -> exactly 6 ft.
    expect(cmToFeetInches(182.9)).toEqual({ feet: 6, inches: 0 });
    expect(cmToFeetInches(152.4)).toEqual({ feet: 5, inches: 0 });
  });

  it("formats the way the UI shows it", () => {
    expect(formatFeetInches(170)).toBe("5'7\"");
    expect(formatFeetInches(182.9)).toBe("6'0\"");
  });

  it("round-trips within an inch", () => {
    for (let cm = 130; cm <= 215; cm += 1) {
      const { feet, inches } = cmToFeetInches(cm);
      const backToCm = (feet * 12 + inches) * 2.54;
      expect(Math.abs(backToCm - cm), `${cm} cm`).toBeLessThanOrEqual(1.27);
    }
  });
});
