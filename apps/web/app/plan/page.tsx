"use client";

import { formatMoney } from "@nutrifree/data";
import type { DayPlan, Tier } from "@nutrifree/engine";
import Link from "next/link";
import { useDerived } from "@/lib/derive";
import { useHydrated, useStore } from "@/lib/store";
import { SafetyCard } from "@/components/SafetyCard";
import { Button, Card, EmptyState, Pill, SectionTitle } from "@/components/ui";

const TIERS: Tier[] = ["economic", "medium", "premium"];

const TIER_BLURB: Record<Tier, string> = {
  economic: "Cheapest food that still hits your numbers.",
  medium: "Around what you said you can spend.",
  premium: "For when there's more room in the budget.",
};

export default function PlanPage() {
  const hydrated = useHydrated();
  const derived = useDerived();
  const tier = useStore((s) => s.tier);
  const setTier = useStore((s) => s.setTier);
  const excludeRecipe = useStore((s) => s.excludeRecipe);
  const excluded = useStore((s) => s.excludedRecipeIds);
  const clearExclusions = useStore((s) => s.clearExclusions);

  if (!hydrated) {
    return <div className="h-64 animate-pulse rounded-2xl bg-surface-2" />;
  }

  if (derived.safety?.blockPrescription) {
    return <SafetyCard safety={derived.safety} />;
  }

  if (!derived.targets) {
    return (
      <EmptyState
        title="No plan yet"
        body="Answer a few questions and I'll build three days of food around your numbers."
        action={
          <Link href="/">
            <Button>Talk to the coach</Button>
          </Link>
        }
      />
    );
  }

  if (derived.planProblem) {
    return (
      <div className="space-y-4">
        <Card className="border-accent/40">
          <SectionTitle>I couldn't build a plan</SectionTitle>
          <p className="text-sm leading-relaxed">{derived.planProblem}</p>
        </Card>
        {excluded.length > 0 ? (
          <Button variant="secondary" onClick={clearExclusions} full>
            Put back the {excluded.length} dishes I skipped
          </Button>
        ) : null}
      </div>
    );
  }

  const plans = derived.plans;
  const plan = plans?.[tier];
  if (!plans || !plan) return null;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Your plan</h1>
        <p className="text-sm text-ink-soft">
          Same calories and protein in all three. Different food, different cost.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Price tier"
        className="flex gap-1 rounded-2xl border border-border bg-surface p-1"
      >
        {TIERS.map((candidate) => (
          <button
            key={candidate}
            role="tab"
            aria-selected={candidate === tier}
            onClick={() => setTier(candidate)}
            className={`flex-1 rounded-xl px-2 py-2.5 text-sm font-semibold capitalize transition ${
              candidate === tier
                ? "bg-brand text-brand-ink"
                : "text-ink-soft hover:text-ink"
            }`}
          >
            {candidate}
            <span className="mt-0.5 block text-[0.7rem] font-medium opacity-80 tabular-nums">
              {formatMoney(plans[candidate].dailyCost, derived.region)}
            </span>
          </button>
        ))}
      </div>

      <p className="px-1 text-sm text-ink-soft">{TIER_BLURB[tier]}</p>

      <PlanSummary
        plan={plan}
        derived={derived}
        cheapest={plans.economic}
        onPickCheapest={() => setTier("economic")}
      />

      <ul className="space-y-3">
        {plan.meals.map((meal) => (
          <li key={meal.slot}>
            <Card>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-ink-faint">
                    {meal.slot}
                  </p>
                  <h3 className="mt-0.5 font-semibold">{meal.recipe.name}</h3>
                  <p className="mt-1 text-sm tabular-nums text-ink-soft">
                    {meal.servings === 1 ? "1 serving" : `${meal.servings} servings`}{" "}
                    · {meal.kcal} kcal · {meal.proteinG} g protein ·{" "}
                    {formatMoney(meal.cost, derived.region)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => excludeRecipe(meal.recipe.id)}
                  className="shrink-0 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-ink-soft hover:border-ink-faint"
                >
                  Not this
                </button>
              </div>

              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-brand">
                  Ingredients and method
                </summary>
                <ul className="mt-2 space-y-1 text-sm text-ink-soft">
                  {meal.recipe.ingredients.map((ingredient) => (
                    <li key={ingredient.name} className="flex justify-between gap-3">
                      <span>{ingredient.name}</span>
                      <span className="tabular-nums">
                        {Math.round(ingredient.grams * meal.servings)} g
                      </span>
                    </li>
                  ))}
                </ul>
                <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-ink-soft">
                  {meal.recipe.method.map((stepText) => (
                    <li key={stepText}>{stepText}</li>
                  ))}
                </ol>
              </details>
            </Card>
          </li>
        ))}
      </ul>

      <ShoppingList plan={plan} />

      {excluded.length > 0 ? (
        <Button variant="secondary" onClick={clearExclusions} full>
          Put back the {excluded.length}{" "}
          {excluded.length === 1 ? "dish" : "dishes"} I skipped
        </Button>
      ) : null}
    </div>
  );
}

function PlanSummary({
  plan,
  derived,
  cheapest,
  onPickCheapest,
}: {
  plan: DayPlan;
  derived: ReturnType<typeof useDerived>;
  cheapest: DayPlan;
  onPickCheapest: () => void;
}) {
  const targets = derived.targets;
  if (!targets) return null;

  const share =
    plan.costShareOfBudget !== undefined
      ? Math.round(plan.costShareOfBudget * 100)
      : undefined;
  const overBudget = plan.withinStatedBudget === false;
  // Only the cheapest tier can honestly claim nothing cheaper exists.
  const nothingCheaper = overBudget && plan.tier === "economic";

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="brand">
          {formatMoney(plan.dailyCost, derived.region)} a day
        </Pill>
        <Pill tone={plan.withinKcalTolerance ? "neutral" : "accent"}>
          {plan.totals.kcal} / {targets.kcal} kcal
        </Pill>
        <Pill tone={plan.withinProteinTolerance ? "neutral" : "accent"}>
          {plan.totals.proteinG} / {targets.proteinG} g protein
        </Pill>
      </div>

      {share !== undefined ? (
        <div className="mt-3 text-sm leading-relaxed text-ink-soft">
          {nothingCheaper ? (
            <p>
              This is {share}% of the budget you gave me. At {targets.kcal} kcal a
              day I can't get it any lower with the food I know about — that's the
              honest answer, not a nudge to spend more.
            </p>
          ) : overBudget ? (
            <>
              <p>
                This is {share}% of your daily budget — more than you said you can
                spend. That's expected at this tier: it's the plan for when there
                is room.
              </p>
              {plan.tier !== "economic" ? (
                <button
                  type="button"
                  onClick={onPickCheapest}
                  className="mt-2 font-semibold text-brand underline-offset-2 hover:underline"
                >
                  Show me the economic plan at{" "}
                  {formatMoney(cheapest.dailyCost, derived.region)} instead
                </button>
              ) : null}
            </>
          ) : (
            <p>That's {share}% of your daily food budget.</p>
          )}
        </div>
      ) : null}

      {!plan.withinProteinTolerance ? (
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Protein lands {Math.abs(plan.totals.proteinG - targets.proteinG)} g off
          target — the closest this region's dishes get at your calories.
        </p>
      ) : null}
    </Card>
  );
}

function ShoppingList({ plan }: { plan: DayPlan }) {
  const byAisle = new Map<string, typeof plan.shoppingList>();
  for (const item of plan.shoppingList) {
    const list = byAisle.get(item.aisle) ?? [];
    list.push(item);
    byAisle.set(item.aisle, list);
  }

  return (
    <Card>
      <SectionTitle hint="One day's food, grouped the way a shop is laid out.">
        Shopping list
      </SectionTitle>
      <div className="space-y-3">
        {[...byAisle.entries()].map(([aisle, items]) => (
          <div key={aisle}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
              {aisle}
            </h3>
            <ul className="mt-1 space-y-1 text-sm">
              {items.map((item) => (
                <li key={item.name} className="flex justify-between gap-3">
                  <span>{item.name}</span>
                  <span className="tabular-nums text-ink-soft">{item.grams} g</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  );
}
