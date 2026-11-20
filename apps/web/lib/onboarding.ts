import {
  ACTIVITY_LABELS,
  formatFeetInches,
  type ActivityLevel,
  type DietaryRules,
  type Goal,
  type Profile,
  type Sex,
} from "@nutrifree/engine";
import { countryOf } from "@nutrifree/data";
import { moneyOf, pricingRegionOf } from "./tiers";

/**
 * Phase 1 onboarding is a scripted state machine, not an LLM (AGENTS.md).
 * Each step is one question, every step can be skipped, and the whole thing is
 * data so the chat transcript, the back button and the profile editor in /me
 * all read from the same definition.
 */

export type AnswerValue = string | number | string[] | null;
export type AnswerMap = Record<string, AnswerValue>;

export const MEASUREMENT_BOUNDS = {
  height: { min: 130, max: 215 },
  weight: { min: 35, max: 200 },
};

export interface Draft {
  name?: string;
  region: string;
  sex?: Sex;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  activity?: ActivityLevel;
  goal?: Goal;
  /** Stated daily food spend, in the currency the dishes are quoted in. */
  dailyBudget?: number;
  dietary: DietaryRules;
  pregnantOrBreastfeeding?: boolean;
  eatingDisorderHistory?: boolean;
  diabetic?: boolean;
}

export type StepInput =
  | { kind: "text"; placeholder: string; maxLength: number }
  | { kind: "measurement"; label: string; min: number; max: number; whole?: boolean; secondary?: (value: number) => string }
  | { kind: "chips"; options: ChoiceOption[] }
  | { kind: "cards"; options: ChoiceOption[] }
  | { kind: "multi"; options: ChoiceOption[]; noneLabel: string }
  | {
      kind: "country";
      placeholder: string;
    }
  | {
      kind: "slider";
      min: number;
      max: number;
      step: number;
      initial: number;
      suffix: string;
      /**
       * The same value in the other unit people think in, shown beside the
       * figure as it moves. A height you cannot picture is one you cannot
       * check, and most people know it in cm or in feet, rarely both.
       */
      secondary?: (value: number) => string;
    };

export interface ChoiceOption {
  value: string;
  label: string;
  hint?: string;
}

export interface Step {
  id: string;
  /** Human name for this answer, shown in the profile editor. */
  label: string;
  /** Only asked when this returns true. */
  when?: (draft: Draft) => boolean;
  prompt: (draft: Draft) => string;
  /** Small print under the question: why we ask, or what we will do with it. */
  note?: (draft: Draft) => string | undefined;
  input: (draft: Draft) => StepInput;
  /** Fold the answer into the draft. */
  apply: (draft: Draft, value: AnswerValue) => void;
  /** The user's own bubble in the transcript. */
  answerLabel: (value: AnswerValue, draft: Draft) => string;
  skipLabel?: string;
}

const ALLERGY_PREFIX = "allergy:";

const DIETARY_OPTIONS: ChoiceOption[] = [
  { value: "halal", label: "Halal" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: `${ALLERGY_PREFIX}dairy`, label: "No dairy" },
  { value: `${ALLERGY_PREFIX}eggs`, label: "No eggs" },
  { value: `${ALLERGY_PREFIX}peanuts`, label: "No peanuts" },
  { value: `${ALLERGY_PREFIX}nuts`, label: "No tree nuts" },
  { value: `${ALLERGY_PREFIX}fish`, label: "No fish" },
  { value: `${ALLERGY_PREFIX}gluten`, label: "No gluten" },
  { value: `${ALLERGY_PREFIX}sesame`, label: "No sesame" },
  { value: `${ALLERGY_PREFIX}soy`, label: "No soy" },
  { value: `${ALLERGY_PREFIX}sulfites`, label: "No sulfites" },
];

const HEALTH_OPTIONS: ChoiceOption[] = [
  { value: "pregnant", label: "Pregnant or breastfeeding" },
  { value: "diabetic", label: "Diabetes" },
  {
    value: "ed-history",
    label: "I've struggled with eating in the past",
  },
];

export const GOAL_OPTIONS: (ChoiceOption & { value: Goal })[] = [
  {
    value: "lose",
    label: "Lose fat",
    hint: "I want to work toward gradual fat loss",
  },
  {
    value: "gain",
    label: "Gain weight",
    hint: "I want to build strength and gain weight gradually",
  },
  {
    value: "shape",
    label: "Change my shape",
    hint: "I want to get stronger while staying near my current weight",
  },
  {
    value: "maintain",
    label: "Just eat healthier",
    hint: "I want better eating habits without a weight-change target",
  },
];

function asString(value: AnswerValue): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asNumber(value: AnswerValue): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function asList(value: AnswerValue): string[] {
  return Array.isArray(value) ? value : [];
}

export const STEPS: Step[] = [
  {
    id: "name",
    label: "Name",
    prompt: () => "Hi, I’m your nutrition coach. What should I call you?",
    note: () =>
      "You can start for free. Add your email to back up your progress from this browser.",
    input: () => ({
      kind: "text",
      placeholder: "Your name",
      maxLength: 40,
    }),
    apply: (draft, value) => {
      const name = asString(value)?.trim();
      if (name) draft.name = name;
    },
    answerLabel: (value) => asString(value)?.trim() || "I'd rather not say",
    skipLabel: "Skip",
  },
  {
    id: "region",
    label: "Country",
    prompt: (draft) =>
      draft.name
        ? `Good to meet you, ${draft.name}. Which country are you shopping in?`
        : "Which country are you shopping in?",
    note: () => "This sets which dishes and staples I plan your meals from.",
    input: () => ({
      kind: "country",
      placeholder: "Start typing your country",
    }),
    apply: (draft, value) => {
      const code = asString(value);
      if (code) draft.region = code;
    },
    answerLabel: (value, draft) => countryOf(asString(value) ?? draft.region).name,
  },
  {
    id: "goal",
    label: "Goal",
    prompt: () => "What are you here to do?",
    note: () => "If you’re unsure where to start, choose Just eat healthier.",
    input: () => ({ kind: "cards", options: GOAL_OPTIONS }),
    apply: (draft, value) => {
      const goal = asString(value);
      if (goal) draft.goal = goal as Goal;
    },
    answerLabel: (value) =>
      GOAL_OPTIONS.find((o) => o.value === asString(value))?.label ?? "Not sure yet",
  },
  {
    id: "sex",
    label: "Sex",
    prompt: () => "Which sex should I use for your calorie estimate?",
    note: () =>
      "Your answer helps the coach estimate your energy needs.",
    input: () => ({
      kind: "chips",
      options: [
        { value: "female", label: "Female" },
        { value: "male", label: "Male" },
      ],
    }),
    apply: (draft, value) => {
      const sex = asString(value);
      if (sex) draft.sex = sex as Sex;
    },
    answerLabel: (value) => (asString(value) === "male" ? "Male" : "Female"),
  },
  {
    id: "age",
    label: "Age",
    prompt: () => "How old are you?",
    input: () => ({
      kind: "measurement",
      min: 14,
      max: 90,
      whole: true,
      label: "Age (years)",
    }),
    apply: (draft, value) => {
      const age = asNumber(value);
      if (age) draft.age = age;
    },
    answerLabel: (value) => {
      const age = asNumber(value);
      return age === undefined ? "Age not entered" : `${age} years old`;
    },
  },
  {
    id: "height",
    label: "Height",
    prompt: () => "How tall are you?",
    note: () =>
      "Height is the anchor for everything else, so this one is worth getting right.",
    input: () => ({
      kind: "measurement",
      ...MEASUREMENT_BOUNDS.height,
      label: "Height (cm)",
      secondary: (value) => formatFeetInches(value),
    }),
    apply: (draft, value) => {
      const height = asNumber(value);
      if (height) draft.heightCm = height;
    },
    answerLabel: (value) => {
      const cm = asNumber(value);
      return cm === undefined ? "Height not entered" : `${cm} cm (${formatFeetInches(cm)})`;
    },
  },
  {
    id: "weight",
    label: "Weight",
    prompt: () => "And roughly what do you weigh?",
    note: () => "An approximate weight is fine. You can update it any time.",
    input: () => ({
      kind: "measurement",
      ...MEASUREMENT_BOUNDS.weight,
      label: "Weight (kg)",
    }),
    apply: (draft, value) => {
      const weight = asNumber(value);
      if (weight) draft.weightKg = weight;
    },
    answerLabel: (value) => {
      const weight = asNumber(value);
      return weight === undefined ? "Weight not entered" : `${weight} kg`;
    },
  },
  {
    id: "activity",
    label: "Activity",
    prompt: () => "How much do you move in a normal week?",
    input: () => ({
      kind: "chips",
      options: (
        ["sedentary", "light", "moderate", "active", "athlete"] as ActivityLevel[]
      ).map((level) => ({
        value: level,
        label: level[0]?.toUpperCase() + level.slice(1),
        hint: ACTIVITY_LABELS[level],
      })),
    }),
    apply: (draft, value) => {
      const activity = asString(value);
      if (activity) draft.activity = activity as ActivityLevel;
    },
    answerLabel: (value) => {
      const level = asString(value) ?? "moderate";
      return level[0]?.toUpperCase() + level.slice(1);
    },
  },
  {
    id: "dietary",
    label: "Food rules",
    prompt: () => "Anything I must not put in your plan?",
    note: () => "Pick as many as apply. I treat these as hard rules, not preferences.",
    input: () => ({
      kind: "multi",
      options: DIETARY_OPTIONS,
      noneLabel: "No restrictions",
    }),
    apply: (draft, value) => {
      const picked = asList(value);
      draft.dietary = {
        halal: picked.includes("halal"),
        vegetarian: picked.includes("vegetarian"),
        vegan: picked.includes("vegan"),
        allergies: picked
          .filter((p) => p.startsWith(ALLERGY_PREFIX))
          .map((p) => p.slice(ALLERGY_PREFIX.length)),
      };
    },
    answerLabel: (value) => {
      const picked = asList(value);
      if (picked.length === 0) return "No restrictions";
      return picked
        .map(
          (p) => DIETARY_OPTIONS.find((o) => o.value === p)?.label ?? p,
        )
        .join(", ");
    },
  },
  {
    id: "health",
    label: "Health",
    prompt: () => "Does any of this apply to you?",
    note: () =>
      "If it does, I'll hand you over to a professional instead of setting numbers. That's the safe answer, not a brush-off.",
    input: (draft) => ({
      kind: "multi",
      options: HEALTH_OPTIONS.filter(
        (option) => option.value !== "pregnant" || draft.sex !== "male",
      ),
      noneLabel: "None of these",
    }),
    apply: (draft, value) => {
      const picked = asList(value);
      draft.pregnantOrBreastfeeding = picked.includes("pregnant");
      draft.diabetic = picked.includes("diabetic");
      draft.eatingDisorderHistory = picked.includes("ed-history");
    },
    answerLabel: (value) => {
      const picked = asList(value);
      if (picked.length === 0) return "None of these";
      return picked
        .map((p) => HEALTH_OPTIONS.find((o) => o.value === p)?.label ?? p)
        .join(", ");
    },
  },
];

export const BUDGET_SETTING: Step = {
  id: "budget",
  label: "Daily food budget",
  prompt: () => "How much can you spend on food in a day?",
  input: (draft) => {
    const pricing = pricingRegionOf(draft.region);
    return {
      kind: "slider",
      min: pricing.budgetRange.min,
      max: pricing.budgetRange.max,
      step: pricing.budgetRange.step,
      initial: pricing.defaultDailyBudget,
      suffix: pricing.symbol,
    };
  },
  apply: (draft, value) => {
    const budget = asNumber(value);
    if (budget && budget > 0) draft.dailyBudget = budget;
  },
  answerLabel: (value, draft) => {
    const budget = asNumber(value);
    if (!budget) return "Not set";
    return `${moneyOf(budget, draft.region)} a day`;
  },
};

export function emptyDraft(region: string): Draft {
  return { region, dietary: {} };
}

/** Fold the answers given so far into a draft profile. */
export function buildDraft(answers: AnswerMap, fallbackRegion: string): Draft {
  const draft = emptyDraft(fallbackRegion);
  for (const step of STEPS) {
    if (step.when && !step.when(draft)) continue;
    if (!(step.id in answers)) break;
    const value = answers[step.id];
    if (value !== null && value !== undefined) step.apply(draft, value);
  }
  const budget = answers[BUDGET_SETTING.id];
  if (budget !== null && budget !== undefined) BUDGET_SETTING.apply(draft, budget);
  return draft;
}

/** The steps asked so far, in order, paired with their answers. */
export function askedSteps(
  answers: AnswerMap,
  fallbackRegion: string,
): { step: Step; value: AnswerValue; draft: Draft }[] {
  const draft = emptyDraft(fallbackRegion);
  const asked: { step: Step; value: AnswerValue; draft: Draft }[] = [];
  for (const step of STEPS) {
    if (step.when && !step.when(draft)) continue;
    if (!(step.id in answers)) break;
    const value = answers[step.id] ?? null;
    asked.push({ step, value, draft: { ...draft, dietary: { ...draft.dietary } } });
    if (value !== null) step.apply(draft, value);
  }
  return asked;
}

/** The question to ask next, or undefined when onboarding is done. */
export function nextStep(
  answers: AnswerMap,
  fallbackRegion: string,
): { step: Step; draft: Draft } | undefined {
  const draft = emptyDraft(fallbackRegion);
  for (const step of STEPS) {
    if (step.when && !step.when(draft)) continue;
    if (!(step.id in answers)) return { step, draft };
    const value = answers[step.id];
    if (value !== null && value !== undefined) step.apply(draft, value);
  }
  return undefined;
}

/** The ids of steps already asked, used by the profile editor. */
export function answeredStepIds(answers: AnswerMap): string[] {
  return STEPS.filter((s) => s.id in answers).map((s) => s.id);
}

/** A complete profile, or undefined while anything essential is missing. */
export function profileOf(draft: Draft): Profile | undefined {
  const { sex, age, heightCm, weightKg, activity, goal } = draft;
  if (!sex || !age || !heightCm || !weightKg || !activity || !goal) {
    return undefined;
  }
  return {
    sex,
    age,
    heightCm,
    weightKg,
    activity,
    goal,
    dietary: draft.dietary,
    pregnantOrBreastfeeding: draft.pregnantOrBreastfeeding,
    eatingDisorderHistory: draft.eatingDisorderHistory,
    diabetic: draft.diabetic,
  };
}

export function stepById(id: string): Step | undefined {
  return STEPS.find((s) => s.id === id);
}

/** Current value of a step, for pre-filling its control when editing. */
export function currentAnswer(
  answers: AnswerMap,
  stepId: string,
): AnswerValue | undefined {
  return answers[stepId];
}
