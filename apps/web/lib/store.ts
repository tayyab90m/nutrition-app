"use client";

import { DEFAULT_REGION, guessRegion, recipeServingGrams } from "@nutrifree/data";
import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { SLOT_SHARE, type Goal, type MealSlot, type PlannedMeal, type Tier } from "@nutrifree/engine";
import {
  askedSteps,
  buildDraft,
  nextStep,
  type AnswerMap,
  type AnswerValue,
} from "./onboarding";
import { isTier, pricingRegionOf, TIERS } from "./tiers";

export interface FoodLogEntry {
  id: string;
  /** ISO date, local day (YYYY-MM-DD). */
  date: string;
  label: string;
  grams: number;
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  source: "search" | "plan" | "manual";
  plannedMeal?: { slot: MealSlot; recipeId: string; snapshot?: PlannedMeal };
}

export interface WeighIn {
  date: string;
  weightKg: number;
}

export type MenuRecipes = Partial<Record<Tier, Partial<Record<MealSlot, string>>>>;

interface MealRotation {
  date: string;
  current: MenuRecipes;
  previous: MenuRecipes;
}

interface NutriState {
  answers: AnswerMap;
  region: string;
  /** Stable per install, so meals are the same every time they are opened. */
  seed: string;
  /** Bumped when the user asks for a different day's meals. */
  dayNonce: number;
  rotateMealsDaily: boolean;
  mealRotation: MealRotation | null;
  shoppingChecklist: { scope: string; checked: string[] } | null;
  /** Which of the three priced plans is showing. */
  tier: Tier;
  logs: FoodLogEntry[];
  weighIns: WeighIn[];
  excludedRecipeIds: string[];
  /**
   * Dishes recently shown in each slot, oldest first. Swapping adds to this
   * rather than banishing the dish: the solver skips what is here until the
   * slot runs out, then the rotation starts over.
   */
  recentBySlot: Record<string, string[]>;
  hydrated: boolean;

  answer: (stepId: string, value: AnswerValue) => void;
  confirmMeasurements: (heightCm: number, weightKg: number, goal?: Goal) => void;
  undoLast: () => void;
  resetOnboarding: () => void;
  addLog: (entry: Omit<FoodLogEntry, "id" | "date"> & { date?: string }) => void;
  logPlannedMeal: (meal: PlannedMeal) => void;
  removeLog: (id: string) => void;
  addWeighIn: (weightKg: number) => void;
  excludeRecipe: (recipeId: string) => void;
  /** "Not this one" — rotate the slot on to the next dish. */
  swapSlot: (slot: MealSlot, recipeId: string) => void;
  reshuffleDay: () => void;
  setRotateMealsDaily: (enabled: boolean) => void;
  rememberDailyMenus: (date: string, recipes: MenuRecipes) => void;
  checkShoppingItem: (scope: string, item: string, checked: boolean) => void;
  setTier: (tier: Tier) => void;
  clearExclusions: () => void;
  setHydrated: () => void;
}

export function accountStateOf(state: Pick<NutriState,
  "answers" | "region" | "seed" | "dayNonce" | "tier" | "logs" | "weighIns" | "excludedRecipeIds" | "recentBySlot"
> & Partial<Pick<NutriState, "rotateMealsDaily" | "mealRotation">>) {
  const { answers, region, seed, dayNonce, tier, logs, weighIns, excludedRecipeIds, recentBySlot } = state;
  return {
    answers, region, seed, dayNonce, tier, logs, weighIns, excludedRecipeIds, recentBySlot,
    rotateMealsDaily: state.rotateMealsDaily ?? false,
    mealRotation: state.mealRotation ?? null,
  };
}

export type AccountState = ReturnType<typeof accountStateOf>;

export function todayIso(date = new Date()): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function useTodayIso(): string {
  const [date, setDate] = useState(todayIso);
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      const now = new Date();
      setDate(todayIso(now));
      const tomorrow = new Date(now);
      tomorrow.setHours(24, 0, 0, 0);
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, tomorrow.getTime() - now.getTime());
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return date;
}

export function isPlannedMealLogged(logs: FoodLogEntry[], meal: Pick<PlannedMeal, "slot">): boolean {
  return logs.some(({ plannedMeal }) => plannedMeal?.slot === meal.slot);
}

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * How many dishes a slot remembers before it loops. A slot has roughly a
 * dozen dishes, so remembering more than this would leave nothing to serve
 * and the rotation would restart on every swap anyway.
 */
const MAX_RECENT_PER_SLOT = 8;

export const useStore = create<NutriState>()(
  persist(
    (set) => ({
      answers: {},
      region: DEFAULT_REGION,
      seed: newId(),
      dayNonce: 0,
      rotateMealsDaily: false,
      mealRotation: null,
      shoppingChecklist: null,
      tier: "medium",
      recentBySlot: {},
      logs: [],
      weighIns: [],
      excludedRecipeIds: [],
      hydrated: false,

      answer: (stepId, value) =>
        set((state) => {
          const answers = { ...state.answers, [stepId]: value };
          const region =
            stepId === "region" && typeof value === "string" ? value : state.region;
          if (
            "budget" in answers &&
            region !== state.region &&
            pricingRegionOf(region).currency !== pricingRegionOf(state.region).currency
          ) {
            answers.budget = null;
          }
          return { answers, region };
        }),

      confirmMeasurements: (height, weight, goal) =>
        set((state) => ({ answers: { ...state.answers, height, weight, ...(goal ? { goal } : {}) } })),

      undoLast: () =>
        set((state) => {
          const last = askedSteps(state.answers, state.region).at(-1)?.step;
          if (!last) return state;
          const { [last.id]: _removed, ...rest } = state.answers;
          void _removed;
          return { answers: rest };
        }),

      resetOnboarding: () =>
        set({
          answers: {},
          logs: [],
          weighIns: [],
          excludedRecipeIds: [],
          recentBySlot: {},
          seed: newId(),
          dayNonce: 0,
          rotateMealsDaily: false,
          mealRotation: null,
          shoppingChecklist: null,
          tier: "medium",
        }),

      addLog: (entry) =>
        set((state) => ({
          logs: [
            ...state.logs,
            { ...entry, id: newId(), date: entry.date ?? todayIso() },
          ],
        })),

      logPlannedMeal: (meal) =>
        set((state) => {
          const date = todayIso();
          if (isPlannedMealLogged(state.logs.filter((log) => log.date === date), meal)) return state;

          return {
            logs: [...state.logs, {
              id: newId(),
              date,
              label: meal.recipe.name,
              grams: Math.round(recipeServingGrams(meal.recipe) * meal.servings),
              kcal: meal.kcal,
              proteinG: meal.proteinG,
              fatG: meal.fatG,
              carbsG: meal.carbsG,
              source: "plan",
              plannedMeal: { slot: meal.slot, recipeId: meal.recipe.id, snapshot: meal },
            }],
          };
        }),

      removeLog: (id) =>
        set((state) => ({ logs: state.logs.filter((l) => l.id !== id) })),

      /**
       * A weigh-in also becomes the profile weight. Without this the app kept
       * telling people to "update your weight in Me and your plans will
       * follow" — asking them to enter the same number twice, and quietly
       * computing their targets from whatever they weighed at signup.
       */
      addWeighIn: (weightKg) =>
        set((state) => {
          const date = todayIso();
          const others = state.weighIns.filter((w) => w.date !== date);
          return {
            weighIns: [...others, { date, weightKg }].sort((a, b) =>
              a.date.localeCompare(b.date),
            ),
            answers: { ...state.answers, weight: weightKg },
          };
        }),

      swapSlot: (slot, recipeId) =>
        set((state) => {
          const date = todayIso();
          if (isPlannedMealLogged(state.logs.filter((log) => log.date === date), { slot })) return state;
          const seen = state.recentBySlot[slot] ?? [];
          if (seen[seen.length - 1] === recipeId) return state;
          return {
            recentBySlot: {
              ...state.recentBySlot,
              // Keep the trail bounded: the pool per slot is roughly a dozen
              // dishes, so a longer memory would only ever empty the slot.
              [slot]: [...seen.filter((id) => id !== recipeId), recipeId].slice(
                -MAX_RECENT_PER_SLOT,
              ),
            },
          };
        }),

      excludeRecipe: (recipeId) =>
        set((state) =>
          state.excludedRecipeIds.includes(recipeId)
            ? state
            : { excludedRecipeIds: [...state.excludedRecipeIds, recipeId] },
        ),

      clearExclusions: () => set({ excludedRecipeIds: [] }),

      reshuffleDay: () => set((state) => ({ dayNonce: state.dayNonce + 1 })),

      setRotateMealsDaily: (enabled) =>
        set((state) => state.rotateMealsDaily === enabled ? state : {
          rotateMealsDaily: enabled,
          mealRotation: null,
        }),

      rememberDailyMenus: (date, recipes) =>
        set((state) => {
          const saved = state.mealRotation;
          if (!state.rotateMealsDaily || (saved && saved.date > date)) return state;
          if (saved?.date === date && TIERS.every((tier) =>
            (Object.keys(SLOT_SHARE) as MealSlot[]).every((slot) =>
              saved.current[tier]?.[slot] === recipes[tier]?.[slot],
            ),
          )) return state;
          const previous = saved?.date === date ? saved.previous : saved?.current ?? {};
          return { mealRotation: { date, current: recipes, previous } };
        }),

      checkShoppingItem: (scope, item, checked) =>
        set((state) => {
          const list = state.shoppingChecklist;
          const items = new Set(list?.scope === scope ? list.checked : []);
          if (checked) items.add(item);
          else items.delete(item);
          return { shoppingChecklist: { scope, checked: [...items] } };
        }),

      setTier: (tier) => set({ tier }),

      setHydrated: () => set({ hydrated: true }),
    }),
    {
      name: "nutrifree-v1",
      version: 2,
      migrate: (persisted, version) => {
        const saved = persisted as Partial<NutriState> | undefined;
        if (version !== 1 || !saved?.region || !saved.answers?.budget) return saved ?? {};
        const { currency } = pricingRegionOf(saved.region);
        // These catalogs used PKR before Saudi and Japanese prices were added.
        if (currency !== "SAR" && currency !== "JPY") return saved;
        return { ...saved, answers: { ...saved.answers, budget: null } };
      },
      partialize: ({ hydrated: _h, ...rest }): Partial<NutriState> => {
        void _h;
        return rest;
      },
      merge: (persisted, current) => {
        const saved = persisted as Partial<NutriState> | undefined;
        return {
          ...current,
          ...saved,
          recentBySlot: saved?.recentBySlot ?? current.recentBySlot,
          tier: isTier(saved?.tier) ? saved.tier : current.tier,
        };
      },
      onRehydrateStorage: () => (state) => {
        // First run: guess the country from the browser before anything renders.
        if (state && Object.keys(state.answers).length === 0) {
          state.region = guessRegion({
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            locale: navigator.language,
          });
        }
        state?.setHydrated();
      },
    },
  ),
);

/** True once persisted state is in place; guards against hydration mismatch. */
export function useHydrated(): boolean {
  return useStore((s) => s.hydrated);
}

export function useDraft() {
  const answers = useStore((s) => s.answers);
  const region = useStore((s) => s.region);
  return useMemo(() => buildDraft(answers, region), [answers, region]);
}

export function useNextStep() {
  const answers = useStore((s) => s.answers);
  const region = useStore((s) => s.region);
  return nextStep(answers, region);
}

export function useIsOnboarded(): boolean {
  return useNextStep() === undefined;
}

/**
 * Note the shape: the selector returns the stable `logs` array and the filter
 * runs in `useMemo`. A selector that builds a new array each call hands
 * useSyncExternalStore a changed snapshot every render — React then loops.
 */
export function useLogsForDate(date: string): FoodLogEntry[] {
  const logs = useStore((s) => s.logs);
  return useMemo(() => logs.filter((l) => l.date === date), [logs, date]);
}
