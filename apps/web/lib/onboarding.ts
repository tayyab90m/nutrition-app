import {
  ACTIVITY_LABELS,
  type ActivityLevel,
  type DietaryRules,
  type Goal,
  type Profile,
  type Sex,
} from "@nutrifree/engine";
import { regionOf, REGIONS } from "@nutrifree/data";

/**
 * Phase 1 onboarding is a scripted state machine, not an LLM (CLAUDE.md).
 * Each step is one question, every step can be skipped, and the whole thing is
 * data so the chat transcript, the back button and the profile editor in /me
 * all read from the same definition.
 */

export type AnswerValue = string | number | string[] | null;
export type AnswerMap = Record<string, AnswerValue>;

export interface Draft {
  name?: string;
  region: string;
  sex?: Sex;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  activity?: ActivityLevel;
  goal?: Goal;
  dietary: DietaryRules;
  pregnantOrBreastfeeding?: boolean;
  eatingDisorderHistory?: boolean;
  diabetic?: boolean;
  dailyBudget?: number;
}

export type StepInput =
  | { kind: "text"; placeholder: string; maxLength: number }
  | { kind: "chips"; options: ChoiceOption[] }
  | { kind: "cards"; options: ChoiceOption[] }
  | { kind: "multi"; options: ChoiceOption[]; noneLabel: string }
  | {
      kind: "slider";
      min: number;
      max: number;
      step: number;
      initial: number;
      suffix: string;
    };

export interface ChoiceOption {
  value: string;
  label: string;
  hint?: string;
}

export interface Step {
  id: string;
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
];

const HEALTH_OPTIONS: ChoiceOption[] = [
  { value: "pregnant", label: "Pregnant or breastfeeding" },
  { value: "diabetic", label: "Diabetes" },
  {
    value: "ed-history",
    label: "I've struggled with eating in the past",
  },
];

const GOAL_OPTIONS: ChoiceOption[] = [
  {
    value: "lose",
    label: "Lose fat",
    hint: "A moderate deficit you can hold for months",
  },
  {
    value: "gain",
    label: "Gain weight",
    hint: "A small surplus, built on protein and lifting",
  },
  {
    value: "shape",
    label: "Change my shape",
    hint: "Eat near maintenance, train hard, recompose",
  },
  {
    value: "maintain",
    label: "Just eat healthier",
    hint: "Hold your weight, improve the food",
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
    prompt: () => "Hi — I'm your nutrition coach. What should I call you?",
    note: () =>
      "Everything stays on this device. No account, no email, nothing to pay.",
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
    prompt: (draft) =>
      draft.name
        ? `Good to meet you, ${draft.name}. Which country are you shopping in?`
        : "Which country are you shopping in?",
    note: () => "This sets the food prices and the currency for your plans.",
    input: () => ({
      kind: "chips",
      options: Object.values(REGIONS).map((region) => ({
        value: region.code,
        label: region.name,
      })),
    }),
    apply: (draft, value) => {
      const code = asString(value);
      if (code) draft.region = code;
    },
    answerLabel: (value, draft) => regionOf(asString(value) ?? draft.region).name,
  },
  {
    id: "goal",
    prompt: () => "What are you here to do?",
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
    prompt: () => "Next, a few numbers. Which does your body match?",
    note: () =>
      "The calorie formula needs this — it changes the result by about 166 kcal.",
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
    prompt: () => "How old are you?",
    input: () => ({
      kind: "slider",
      min: 14,
      max: 90,
      step: 1,
      initial: 30,
      suffix: "years",
    }),
    apply: (draft, value) => {
      const age = asNumber(value);
      if (age) draft.age = age;
    },
    answerLabel: (value) => `${asNumber(value) ?? 30} years old`,
  },
  {
    id: "height",
    prompt: () => "How tall are you?",
    note: () =>
      "Height is the anchor for everything else, so this one is worth getting right.",
    input: () => ({
      kind: "slider",
      min: 130,
      max: 215,
      step: 1,
      initial: 170,
      suffix: "cm",
    }),
    apply: (draft, value) => {
      const height = asNumber(value);
      if (height) draft.heightCm = height;
    },
    answerLabel: (value) => `${asNumber(value) ?? 170} cm`,
  },
  {
    id: "weight",
    prompt: () => "And roughly what do you weigh?",
    note: () => "Close is fine. We'll track the 7-day average, not one morning.",
    input: () => ({
      kind: "slider",
      min: 35,
      max: 200,
      step: 1,
      initial: 70,
      suffix: "kg",
    }),
    apply: (draft, value) => {
      const weight = asNumber(value);
      if (weight) draft.weightKg = weight;
    },
    answerLabel: (value) => `${asNumber(value) ?? 70} kg`,
  },
  {
    id: "activity",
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
    prompt: () => "Last check — does any of this apply to you?",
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
  {
    id: "budget",
    when: (draft) => draft.goal !== undefined,
    prompt: () => "What can you spend on food, per day, for yourself?",
    note: () =>
      "I'll build three plans around this: a cheaper one, one at your budget, and one for when there's room.",
    input: (draft) => {
      const region = regionOf(draft.region);
      return {
        kind: "slider",
        min: region.budgetRange.min,
        max: region.budgetRange.max,
        step: region.budgetRange.step,
        initial: region.defaultDailyBudget,
        suffix: region.currency,
      };
    },
    apply: (draft, value) => {
      const budget = asNumber(value);
      if (budget) draft.dailyBudget = budget;
    },
    answerLabel: (value, draft) => {
      const region = regionOf(draft.region);
      return `${region.symbol}${asNumber(value) ?? region.defaultDailyBudget} a day`;
    },
  },
];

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
