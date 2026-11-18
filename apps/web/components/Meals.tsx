"use client";

import { formatIngredientAmount, type MealSlot, type PlannedMeal } from "@nutrifree/engine";
import Link from "next/link";
import { useState } from "react";
import { useDerived } from "@/lib/derive";
import { useDraft, useHydrated, useStore } from "@/lib/store";
import { moneyOf, TIER_LABEL, TIERS } from "@/lib/tiers";
import { SafetyCard } from "./SafetyCard";
import { Button, Card, EmptyState, Eyebrow, SwapIcon } from "./ui";

const SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

export function Meals() {
  const hydrated = useHydrated();
  const draft = useDraft();
  const derived = useDerived();
  const swapSlot = useStore((s) => s.swapSlot);
  const excluded = useStore((s) => s.excludedRecipeIds);
  const clearExclusions = useStore((s) => s.clearExclusions);
  const reshuffleDay = useStore((s) => s.reshuffleDay);
  const setTier = useStore((s) => s.setTier);

  if (!hydrated) {
    return <div className="h-96 animate-pulse rounded-[1.375rem] bg-surface" />;
  }

  if (derived.safety?.blockPrescription) {
    return <SafetyCard safety={derived.safety} />;
  }

  if (!derived.targets) {
    return (
      <EmptyState
        title="No meals yet"
        body="Answer a few questions and I'll pick three meals a day around your numbers."
        action={
          <Link href="/">
            <Button>Talk to the coach</Button>
          </Link>
        }
      />
    );
  }

  if (derived.mealProblem || !derived.day) {
    return (
      <div className="space-y-4">
        <Card className="border-accent-border">
          <p className="text-sm leading-relaxed">
            {derived.mealProblem ?? "I couldn't pick your meals."}
          </p>
        </Card>
        {excluded.length > 0 ? (
          <Button variant="secondary" onClick={clearExclusions} full>
            Put back the {excluded.length} I skipped
          </Button>
        ) : null}
        <Link href="/me">
          <Button variant="ghost" full>
            Change my food rules
          </Button>
        </Link>
      </div>
    );
  }

  const day = derived.day;
  const rules = describeRules(draft);
  const selectedTier = day.tier;
  const currencyCountry = draft.region;

  return (
    <div className="space-y-5">
      <header>
        <Eyebrow>{todayLabel()}</Eyebrow>
        <h1 className="font-display mt-1.5 text-3xl font-semibold">
          Your three meals
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{rules}</p>
      </header>

      <div
        role="group"
        aria-label="Price tier"
        className="grid grid-cols-3 gap-2"
      >
        {TIERS.map((tier) => {
          const plan = derived.days?.[tier];
          const selected = selectedTier === tier;
          return (
            <button
              key={tier}
              type="button"
              aria-pressed={selected}
              disabled={!plan}
              onClick={() => setTier(tier)}
              className={`min-h-16 rounded-2xl border px-2 py-2.5 text-center transition ${
                selected
                  ? "border-brand bg-brand-soft"
                  : "border-border bg-surface hover:border-border-strong"
              } disabled:opacity-40`}
            >
              <span className="block text-sm font-semibold">
                {TIER_LABEL[tier]}
              </span>
              <span className="tnum mt-0.5 block text-xs text-ink-soft">
                {plan ? `${moneyOf(plan.dailyCost, currencyCountry)} / day` : "Unavailable"}
              </span>
            </button>
          );
        })}
      </div>
      {/* Three meals sit side by side once the screen can hold them. The cards
          stretch to a common height and push their footer down, so the Swap
          buttons line up even when one dish name wraps onto a second line. */}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {day.meals.map((meal) => (
          <li key={meal.slot} className="h-full">
            <MealCard
              meal={meal}
              country={currencyCountry}
              onSwap={() => swapSlot(meal.slot, meal.recipe.id)}
            />
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between rounded-[1.375rem] border border-brand-border bg-brand-soft px-5 py-4">
        <span className="text-sm text-ink-soft">Day total</span>
        <span className="font-display tnum text-[0.9375rem] font-semibold text-brand">
          {moneyOf(day.dailyCost, currencyCountry)} ·{" "}
          {day.totals.kcal.toLocaleString()} kcal · {day.totals.proteinG} g
        </span>
      </div>

      {day.withinTierBudget === false && day.budgetAllowance !== undefined ? (
        <p className="px-1 text-sm leading-relaxed text-ink-soft">
          This plan costs more than its daily budget of{" "}
          {moneyOf(day.budgetAllowance, currencyCountry)}.
        </p>
      ) : null}
      <Link href="/me" className="inline-block text-sm font-semibold text-brand">
        {draft.dailyBudget ? "Change food budget" : "Set a daily food budget"}
      </Link>

      {!day.withinProteinTolerance && derived.targets ? (
        <p className="px-1 text-sm leading-relaxed text-ink-soft">
          Protein lands{" "}
          {Math.abs(day.totals.proteinG - derived.targets.proteinG)} g off your{" "}
          {derived.targets.proteinG} g target — the closest these dishes get at
          your calories. Worth a protein-heavy snack if you can.
        </p>
      ) : null}

      <Button variant="secondary" onClick={reshuffleDay} full>
        Give me a different day
      </Button>

      {excluded.length > 0 ? (
        <Button variant="ghost" onClick={clearExclusions} full>
          Put back the {excluded.length} {excluded.length === 1 ? "dish" : "dishes"}{" "}
          I skipped
        </Button>
      ) : null}
    </div>
  );
}

function MealCard({
  meal,
  country,
  onSwap,
}: {
  meal: PlannedMeal;
  country: string;
  onSwap: () => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = `recipe-${meal.slot}`;

  return (
    <Card className="rise flex h-full flex-col gap-4">
      {/* The swap control lives in the footer rather than beside the title:
          an icon button there left the dish name about 180px and three lines. */}
      <div className="flex items-start gap-3.5">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-[0.875rem] bg-surface-2 text-brand">
          <SlotIcon slot={meal.slot} />
        </div>

        <div className="min-w-0 flex-1">
          <Eyebrow>{SLOT_LABEL[meal.slot]}</Eyebrow>
          <h2 className="font-display mt-1 text-lg font-medium leading-snug">
            {meal.recipe.name}
          </h2>
          <p className="tnum mt-2 text-sm text-ink-soft">
            {moneyOf(meal.cost, country)} · {meal.kcal} kcal ·{" "}
            <span className="font-semibold text-brand">
              {meal.proteinG} g protein
            </span>
            {meal.servings !== 1 ? ` · ${meal.servings} servings` : null}
          </p>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={panelId}
          className="text-sm font-semibold text-brand"
        >
          {open ? "Hide recipe" : "How to make it"}
        </button>

        <button
          type="button"
          onClick={onSwap}
          className="flex min-h-11 items-center gap-2 rounded-full border border-border px-3.5 text-sm font-semibold text-ink-soft transition hover:border-border-strong hover:text-ink"
        >
          <SwapIcon />
          Swap
        </button>
      </div>

      {open ? (
        <div id={panelId} className="border-t border-border pt-3">
          <ul className="space-y-1.5 text-sm text-ink-soft">
            {meal.recipe.ingredients.map((ingredient) => (
              <li key={ingredient.name} className="flex justify-between gap-3">
                <span>{ingredient.name}</span>
                <span className="tnum shrink-0 text-right">
                  <span className="font-medium text-ink">
                    {formatIngredientAmount(ingredient, meal.servings)}
                  </span>
                  {/* The weight behind the count, for anyone who wants to
                      check it or weigh it out. Only worth showing when the
                      headline is a count rather than the grams already. */}
                  {ingredient.unit ? (
                    <span className="block text-xs text-ink-faint">
                      {Math.round(ingredient.grams * meal.servings)} g
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>

          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
            {meal.recipe.method.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      ) : null}
    </Card>
  );
}

function SlotIcon({ slot }: { slot: MealSlot }) {
  const props = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  if (slot === "breakfast") {
    return (
      <svg {...props}>
        <path d="M12 3v2" />
        <circle cx="12" cy="13" r="7" />
        <path d="M9 13h6" />
      </svg>
    );
  }
  if (slot === "lunch") {
    return (
      <svg {...props}>
        <path d="M4 4v7a3 3 0 0 0 3 3v6" />
        <path d="M7 4v6" />
        <path d="M17 4c-1.5 2-2 4-2 6s.5 3 2 3v7" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M3 11h18" />
      <path d="M5 11a7 7 0 0 1 14 0" />
      <path d="M4 16h16" />
    </svg>
  );
}

function describeRules(draft: ReturnType<typeof useDraft>): string {
  const bits: string[] = [];
  if (draft.weightKg) bits.push(`${draft.weightKg} kg`);
  if (draft.activity) bits.push(`${draft.activity}ly active`.replace("ly ly", "ly "));
  if (draft.goal) {
    bits.push(
      { lose: "losing fat", gain: "gaining", shape: "changing shape", maintain: "maintaining" }[
        draft.goal
      ],
    );
  }
  const rules = draft.dietary;
  if (rules?.vegan) bits.push("vegan");
  else if (rules?.vegetarian) bits.push("vegetarian");
  if (rules?.halal) bits.push("halal");
  for (const allergy of rules?.allergies ?? []) bits.push(`no ${allergy}`);
  return `Chosen for ${bits.join(" · ")}.`;
}

function todayLabel(): string {
  return new Date().toLocaleDateString(undefined, { weekday: "long" });
}
