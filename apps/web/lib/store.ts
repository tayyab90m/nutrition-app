"use client";

import { DEFAULT_REGION, guessRegion } from "@nutrifree/data";
import type { Tier } from "@nutrifree/engine";
import { useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  buildDraft,
  nextStep,
  STEPS,
  type AnswerMap,
  type AnswerValue,
} from "./onboarding";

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
}

export interface WeighIn {
  date: string;
  weightKg: number;
}

interface NutriState {
  answers: AnswerMap;
  region: string;
  tier: Tier;
  /** Stable per install, so plans are the same every time they are opened. */
  seed: string;
  logs: FoodLogEntry[];
  weighIns: WeighIn[];
  excludedRecipeIds: string[];
  hydrated: boolean;

  answer: (stepId: string, value: AnswerValue) => void;
  undoLast: () => void;
  resetOnboarding: () => void;
  setTier: (tier: Tier) => void;
  addLog: (entry: Omit<FoodLogEntry, "id" | "date"> & { date?: string }) => void;
  removeLog: (id: string) => void;
  addWeighIn: (weightKg: number) => void;
  excludeRecipe: (recipeId: string) => void;
  clearExclusions: () => void;
  setHydrated: () => void;
}

export function todayIso(date = new Date()): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export const useStore = create<NutriState>()(
  persist(
    (set, get) => ({
      answers: {},
      region: DEFAULT_REGION,
      tier: "medium",
      seed: newId(),
      logs: [],
      weighIns: [],
      excludedRecipeIds: [],
      hydrated: false,

      answer: (stepId, value) =>
        set((state) => {
          const answers = { ...state.answers, [stepId]: value };
          // Changing the country mid-flow has to move the budget with it.
          const region =
            stepId === "region" && typeof value === "string" ? value : state.region;
          const next: Partial<NutriState> = { answers, region };
          if (stepId === "region") {
            const { budget: _dropped, ...rest } = answers;
            void _dropped;
            next.answers = rest;
          }
          return next;
        }),

      undoLast: () =>
        set((state) => {
          const asked = STEPS.filter((s) => s.id in state.answers);
          const last = asked[asked.length - 1];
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
          seed: newId(),
        }),

      setTier: (tier) => set({ tier }),

      addLog: (entry) =>
        set((state) => ({
          logs: [
            ...state.logs,
            { ...entry, id: newId(), date: entry.date ?? todayIso() },
          ],
        })),

      removeLog: (id) =>
        set((state) => ({ logs: state.logs.filter((l) => l.id !== id) })),

      addWeighIn: (weightKg) =>
        set((state) => {
          const date = todayIso();
          const others = state.weighIns.filter((w) => w.date !== date);
          return {
            weighIns: [...others, { date, weightKg }].sort((a, b) =>
              a.date.localeCompare(b.date),
            ),
          };
        }),

      excludeRecipe: (recipeId) =>
        set((state) =>
          state.excludedRecipeIds.includes(recipeId)
            ? state
            : { excludedRecipeIds: [...state.excludedRecipeIds, recipeId] },
        ),

      clearExclusions: () => set({ excludedRecipeIds: [] }),

      setHydrated: () => set({ hydrated: true }),
    }),
    {
      name: "nutrifree-v1",
      version: 1,
      partialize: ({ hydrated: _h, ...rest }) => {
        void _h;
        return rest;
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
  return buildDraft(answers, region);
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
