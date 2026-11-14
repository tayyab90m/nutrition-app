import { describe, expect, it } from "vitest";
import {
  adaptKcal,
  computeTargets,
  kcalOfMacros,
  KCAL_FLOOR,
  proteinReferenceWeightKg,
  splitMacros,
  targetsForKcal,
} from "./targets";
import type { Profile } from "./types";

const male30: Profile = {
  heightCm: 172,
  weightKg: 78,
  age: 30,
  sex: "male",
  activity: "moderate",
  goal: "lose",
};

describe("computeTargets — lose", () => {
  const targets = computeTargets(male30);

  it("derives BMR and TDEE by hand-computed values", () => {
    // BMR 1710, TDEE 1710 × 1.55 = 2650.5 → 2651 rounded
    expect(targets.bmr).toBe(1710);
    expect(targets.tdee).toBe(2651);
  });

  it("applies a 17.5% deficit rounded to 10 kcal", () => {
    // 2650.5 × 0.825 = 2186.66 → 2190
    expect(targets.kcal).toBe(2190);
    expect(targets.flooredToMinimum).toBe(false);
  });

  it("sets protein at 2.0 g/kg and fat at 25% of calories", () => {
    expect(targets.proteinG).toBe(156); // 2.0 × 78
    expect(targets.fatG).toBe(61); // 2190 × 0.25 / 9 = 60.83
    expect(targets.carbsG).toBe(254); // (2190 − 624 − 549) / 4 = 254.25
  });

  it("keeps the macro split within a rounding error of the calorie target", () => {
    expect(Math.abs(kcalOfMacros(targets) - targets.kcal)).toBeLessThanOrEqual(5);
  });

  it("sets fibre, water and sodium from body weight and calories", () => {
    expect(targets.fibreG).toBe(31); // 2.19 × 14 = 30.66
    expect(targets.waterMl).toBe(2750); // 78 × 35 = 2730 → nearest 50
    expect(targets.sodiumMaxMg).toBe(2300);
  });

  it("paces loss at 0.5–1% of body weight per week", () => {
    expect(targets.paceKgPerWeek).toEqual({ min: 0.39, max: 0.78 });
  });

  it("explains every number it prescribes", () => {
    for (const key of ["bmr", "tdee", "kcal", "proteinG", "fatG", "carbsG"]) {
      expect(targets.explanations[key] ?? "").not.toBe("");
    }
  });
});

describe("computeTargets — gain", () => {
  const targets = computeTargets({
    heightCm: 175,
    weightKg: 60,
    age: 22,
    sex: "male",
    activity: "active",
    goal: "gain",
  });

  it("applies a 12.5% surplus to the hand-computed TDEE", () => {
    // BMR 600 + 1093.75 − 110 + 5 = 1588.75; TDEE × 1.725 = 2740.59
    expect(targets.bmr).toBe(1589);
    expect(targets.tdee).toBe(2741);
    // 2740.59 × 1.125 = 3083.16 → 3080
    expect(targets.kcal).toBe(3080);
  });

  it("sets protein at 1.8 g/kg and fat at 27.5% of calories", () => {
    expect(targets.proteinG).toBe(108); // 1.8 × 60
    expect(targets.fatG).toBe(94); // 3080 × 0.275 / 9 = 94.1
  });

  it("paces gain at 0.25–0.5 kg per week", () => {
    expect(targets.paceKgPerWeek).toEqual({ min: 0.25, max: 0.5 });
  });
});

describe("computeTargets — calorie floors", () => {
  it("never prescribes below 1,200 kcal for a woman", () => {
    const targets = computeTargets({
      heightCm: 150,
      weightKg: 45,
      age: 60,
      sex: "female",
      activity: "sedentary",
      goal: "lose",
    });
    // BMR 450 + 937.5 − 300 − 161 = 926.5; TDEE 1111.8; −17.5% = 917.2
    expect(targets.bmr).toBe(927);
    expect(targets.kcal).toBe(KCAL_FLOOR.female);
    expect(targets.flooredToMinimum).toBe(true);
    expect(targets.explanations.kcal).toContain("lowest");
  });

  it("never prescribes below 1,500 kcal for a man", () => {
    const targets = computeTargets({
      heightCm: 160,
      weightKg: 55,
      age: 70,
      sex: "male",
      activity: "sedentary",
      goal: "lose",
    });
    expect(targets.kcal).toBe(KCAL_FLOOR.male);
    expect(targets.flooredToMinimum).toBe(true);
  });
});

describe("computeTargets — shape", () => {
  const base: Profile = {
    heightCm: 180,
    weightKg: 80,
    age: 30,
    sex: "male",
    activity: "moderate",
    goal: "shape",
  };

  it("eats at maintenance when body fat is unknown", () => {
    const targets = computeTargets(base);
    expect(targets.kcal).toBe(Math.round(targets.tdee / 10) * 10);
  });

  it("cuts 7.5% when a man's body fat is above 20%", () => {
    const targets = computeTargets({ ...base, bodyFatPct: 25 });
    // Katch-McArdle BMR 1666 × 1.55 = 2582.3; × 0.925 = 2388.6 → 2390
    expect(targets.bmrFormula).toBe("katch-mcardle");
    expect(targets.kcal).toBe(2390);
  });

  it("asks for the highest protein of any goal", () => {
    const targets = computeTargets(base);
    expect(targets.proteinG).toBe(176); // 2.2 × 80
  });
});

describe("proteinReferenceWeightKg", () => {
  it("uses body weight up to BMI 30", () => {
    expect(proteinReferenceWeightKg(male30)).toBe(78);
  });

  it("uses adjusted body weight above BMI 30", () => {
    // 160 cm healthy max 63.7 kg; 63.7 + 0.25 × (90 − 63.7) = 70.275
    const reference = proteinReferenceWeightKg({
      heightCm: 160,
      weightKg: 90,
      age: 35,
      sex: "female",
      activity: "light",
      goal: "lose",
    });
    expect(reference).toBeCloseTo(70.275, 3);
  });
});

describe("adaptKcal", () => {
  const pace = { min: 0.4, max: 0.8 }; // midpoint 0.6 kg/week

  it("holds calories when the trend is on pace", () => {
    const result = adaptKcal({
      currentKcal: 2200,
      goal: "lose",
      observedWeeklyChangeKg: -0.6,
      paceKgPerWeek: pace,
      sex: "male",
    });
    expect(result.deltaKcal).toBe(0);
    expect(result.kcal).toBe(2200);
  });

  it("cuts calories when loss is too slow", () => {
    const result = adaptKcal({
      currentKcal: 2200,
      goal: "lose",
      observedWeeklyChangeKg: -0.1,
      paceKgPerWeek: pace,
      sex: "male",
    });
    expect(result.deltaKcal).toBe(-100);
    expect(result.kcal).toBe(2100);
  });

  it("takes the bigger step when the trend is far off", () => {
    const result = adaptKcal({
      currentKcal: 2200,
      goal: "lose",
      observedWeeklyChangeKg: 0.5,
      paceKgPerWeek: pace,
      sex: "male",
    });
    expect(result.deltaKcal).toBe(-150);
  });

  it("adds calories when loss is too fast", () => {
    const result = adaptKcal({
      currentKcal: 2200,
      goal: "lose",
      observedWeeklyChangeKg: -1.4,
      paceKgPerWeek: pace,
      sex: "male",
    });
    expect(result.deltaKcal).toBe(150);
    expect(result.kcal).toBe(2350);
  });

  it("refuses to go below the floor", () => {
    const result = adaptKcal({
      currentKcal: 1200,
      goal: "lose",
      observedWeeklyChangeKg: 0,
      paceKgPerWeek: pace,
      sex: "female",
    });
    expect(result.kcal).toBe(1200);
    expect(result.deltaKcal).toBe(0);
    expect(result.reason).toContain("lowest");
  });
});

describe("targetsForKcal", () => {
  const profile: Profile = {
    heightCm: 175,
    weightKg: 80,
    age: 30,
    sex: "male",
    activity: "moderate",
    goal: "lose",
  };

  it("keeps everything that does not follow from calories", () => {
    const base = computeTargets(profile);
    const adapted = targetsForKcal(profile, base.kcal - 150);

    expect(adapted.bmr).toBe(base.bmr);
    expect(adapted.tdee).toBe(base.tdee);
    expect(adapted.waterMl).toBe(base.waterMl);
    expect(adapted.sodiumMaxMg).toBe(base.sodiumMaxMg);
    expect(adapted.paceKgPerWeek).toEqual(base.paceKgPerWeek);
  });

  it("moves the macro split and fibre with the new calories", () => {
    const base = computeTargets(profile);
    const target = base.kcal - 150;
    const adapted = targetsForKcal(profile, target);

    expect(adapted.kcal).toBe(target);
    // 14 g of fibre per 1,000 kcal, hand-computed from the new figure.
    expect(adapted.fibreG).toBe(Math.round((target / 1000) * 14));
    expect({
      proteinG: adapted.proteinG,
      fatG: adapted.fatG,
      carbsG: adapted.carbsG,
    }).toEqual(splitMacros(target, profile));
  });

  it("never returns a figure below the calorie floor", () => {
    const female: Profile = { ...profile, sex: "female", weightKg: 50 };
    const adapted = targetsForKcal(female, 900);

    expect(adapted.kcal).toBe(1200);
    expect(adapted.flooredToMinimum).toBe(true);
  });
});
