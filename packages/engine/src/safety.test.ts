import { describe, expect, it } from "vitest";
import { assessSafety } from "./safety.js";
import type { Profile } from "./types.js";

const adult: Profile = {
  heightCm: 170,
  weightKg: 70,
  age: 30,
  sex: "female",
  activity: "light",
  goal: "lose",
};

describe("assessSafety", () => {
  it("clears a healthy adult", () => {
    const result = assessSafety(adult);
    expect(result.blockPrescription).toBe(false);
    expect(result.reasons).toHaveLength(0);
  });

  it("blocks numbers for under-18s", () => {
    const result = assessSafety({ ...adult, age: 16 });
    expect(result.blockPrescription).toBe(true);
    expect(result.reasons.map((r) => r.code)).toContain("under-18");
  });

  it("blocks numbers during pregnancy or breastfeeding", () => {
    const result = assessSafety({ ...adult, pregnantOrBreastfeeding: true });
    expect(result.reasons.map((r) => r.code)).toContain("pregnancy");
  });

  it("blocks numbers with a history of disordered eating", () => {
    const result = assessSafety({ ...adult, eatingDisorderHistory: true });
    expect(result.reasons.map((r) => r.code)).toContain(
      "eating-disorder-history",
    );
  });

  it("blocks numbers below BMI 17", () => {
    // 45 kg at 170 cm = BMI 15.6
    const result = assessSafety({ ...adult, weightKg: 45 });
    expect(result.reasons.map((r) => r.code)).toContain("bmi-below-17");
  });

  it("blocks numbers for diabetes", () => {
    const result = assessSafety({ ...adult, diabetic: true });
    expect(result.reasons.map((r) => r.code)).toContain("diabetes");
  });

  it("warns but still prescribes above BMI 40", () => {
    // 120 kg at 170 cm = BMI 41.5
    const result = assessSafety({ ...adult, weightKg: 120 });
    expect(result.blockPrescription).toBe(false);
    expect(result.notes.map((n) => n.code)).toContain("bmi-above-40");
  });

  it("rejects implausible measurements", () => {
    const result = assessSafety({ ...adult, heightCm: 420, weightKg: 70 });
    expect(result.reasons.map((r) => r.code)).toContain("implausible-input");
  });

  it("never shames: no reason mentions fault or failure", () => {
    const all = [
      assessSafety({ ...adult, age: 15 }),
      assessSafety({ ...adult, weightKg: 120 }),
      assessSafety({ ...adult, weightKg: 45 }),
    ];
    const text = all
      .flatMap((a) => [...a.reasons, ...a.notes])
      .map((r) => r.message.toLowerCase())
      .join(" ");
    for (const word of ["obese", "fat", "lazy", "fault", "overweight"]) {
      expect(text).not.toContain(word);
    }
  });
});
