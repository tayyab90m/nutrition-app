"use client";

import { countryOf, hasOwnCuisine, poolRegionFor } from "@nutrifree/data";
import { ACTIVITY_LABELS, type MealSlot, type PlannedMeal } from "@nutrifree/engine";
import { AppLink } from "@/components/AppLink";
import { useEffect, useState } from "react";
import { useDerived } from "@/lib/derive";
import { formatMealIngredient, platedPortions } from "@/lib/plated-portions";
import { isPlannedMealLogged, useTodayIso, useDraft, useHydrated, useLogsForDate, useStore } from "@/lib/store";
import { moneyOf, TIER_LABEL, TIERS } from "@/lib/tiers";
import { SafetyCard } from "./SafetyCard";
import { GroceryChecklist } from "./GroceryChecklist";
import { Button, ButtonLink, Card, EmptyState, Eyebrow, SwapIcon } from "./ui";

const SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

export function Meals() {
  const date = useTodayIso();
  const logs = useLogsForDate(date);
  const logPlannedMeal = useStore((state) => state.logPlannedMeal);
  const hydrated = useHydrated();
  const draft = useDraft();
  const derived = useDerived();
  const swapSlot = useStore((s) => s.swapSlot);
  const excluded = useStore((s) => s.excludedRecipeIds);
  const clearExclusions = useStore((s) => s.clearExclusions);
  const rotateMealsDaily = useStore((s) => s.rotateMealsDaily);
  const setRotateMealsDaily = useStore((s) => s.setRotateMealsDaily);
  const reshuffleDay = useStore((s) => s.reshuffleDay);
  const setTier = useStore((s) => s.setTier);
  const hasPlan = hydrated && !!derived.day;
  useEffect(() => {
    if (!hasPlan) return;
    const slot = window.location.hash.slice(1);
    if (Object.hasOwn(SLOT_LABEL, slot)) document.getElementById(slot)?.scrollIntoView({ block: "start" });
  }, [hasPlan]);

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
        body="Answer a few questions to get a full day of meals and a snack."
        action={<ButtonLink href="/">Talk to the coach</ButtonLink>}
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
        <ButtonLink href="/me" variant="ghost" full>Change my food rules</ButtonLink>
      </div>
    );
  }

  const day = derived.day;
  const rules = describeRules(draft);
  const selectedTier = day.tier;
  const currencyCountry = draft.region;
  const country = countryOf(currencyCountry);
  const catalog = countryOf(poolRegionFor(currencyCountry));
  const waterLitres = derived.targets.waterMl / 1000;

  return (
    <div className="space-y-5">
      <header className="dashboard-hero surface-enter rounded-[1.75rem] border border-border p-5 shadow-card sm:p-7">
        <Eyebrow>{todayLabel()}</Eyebrow>
        <h1 className="font-display mt-1.5 text-3xl font-semibold">
          Your full-day meal plan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{rules}</p>
        <p className="mt-1 text-sm text-ink-soft">
          {hasOwnCuisine(country.code)
            ? `Menu for ${country.name} · Estimated grocery costs`
            : `Menu for ${country.name} uses recipes and estimated prices from ${catalog.name}.`}
        </p>
      </header>

      <div
        role="group"
        aria-label="Price tier"
        className="relative isolate grid grid-cols-3 rounded-2xl border border-border bg-surface-2 p-1"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-1">
          <span
            className="block h-full w-1/3 rounded-xl bg-brand shadow-sm motion-safe:transition-transform motion-safe:duration-300 motion-indicator"
            style={{ transform: `translateX(${Math.max(0, selectedTier ? TIERS.indexOf(selectedTier) : 0) * 100}%)` }}
          />
        </div>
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
              className={`relative min-h-16 rounded-xl px-1 py-2.5 text-center outline-offset-[-3px] focus-visible:outline-2 motion-safe:transition-colors ${
                selected
                  ? "text-brand-ink"
                  : "text-ink enabled:hover:bg-surface"
              } disabled:opacity-40`}
            >
              <span className="block text-sm font-semibold">
                {TIER_LABEL[tier]}
              </span>
              <span className={`tnum mt-0.5 block text-xs ${selected ? "text-brand-ink" : "text-ink-soft"}`}>
                {plan ? `${moneyOf(plan.dailyCost, currencyCountry)} / day` : "Unavailable"}
              </span>
            </button>
          );
        })}
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
        <input
          type="checkbox"
          checked={rotateMealsDaily}
          onChange={(event) => setRotateMealsDaily(event.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-brand"
        />
        <span>
          <span className="block font-medium">Different meals each day</span>
          <span className="block text-sm text-ink-soft">Pick different recipes from your last menu where your food preferences allow.</span>
        </span>
      </label>

      <Card>
        <h2 className="font-display text-lg font-semibold">Water for the day</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">
          Aim for about <strong className="text-ink">{waterLitres} L of fluids</strong>, spread throughout the day.
          Choose water often and drink more when it is hot or you are active. Follow any fluid limit from your care team.
        </p>
      </Card>

      <ul className="grid gap-3 sm:grid-cols-2">
        {day.meals.map((meal) => (
          <li key={meal.slot} id={meal.slot} className="h-full scroll-mt-5">
            <MealCard
              meal={meal}
              logged={isPlannedMealLogged(logs, meal)}
              onLog={() => logPlannedMeal(meal)}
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

      <GroceryChecklist items={day.shoppingList} date={date} />

      {day.meals.some((meal) => meal.recipe.currency !== day.currency) ? (
        <p className="text-sm text-ink-soft">The day’s cost excludes meals priced in another currency.</p>
      ) : null}
      {day.withinTierBudget === false && day.budgetAllowance !== undefined ? (
        <p className="px-1 text-sm leading-relaxed text-ink-soft">
          {selectedTier === "premium" ? "This plan costs less than the Premium spending target of " : "This plan costs more than its daily budget of "}
          {moneyOf(day.budgetAllowance, currencyCountry)}.
        </p>
      ) : null}
      <AppLink href="/me#food-budget" className="inline-block text-sm font-semibold text-brand">
        {draft.dailyBudget ? "Change food budget" : "Set a daily food budget"}
      </AppLink>

      {!day.withinProteinTolerance && derived.targets ? (
        <p className="px-1 text-sm leading-relaxed text-ink-soft">
          This plan is{" "}
          {Math.abs(day.totals.proteinG - derived.targets.proteinG)} g off your{" "}
          daily protein target of {derived.targets.proteinG} g.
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
  logged,
  onLog,
  onSwap,
}: {
  meal: PlannedMeal;
  logged: boolean;
  onLog: () => void;
  onSwap: () => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = `recipe-${meal.slot}`;

  return (
    <Card className={`flex h-full flex-col gap-4 ${logged ? "border-brand-border" : ""}`}>
      <div>
        <div className="flex items-center justify-between gap-3">
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold uppercase tracking-wide text-brand">
            {SLOT_LABEL[meal.slot]}
          </span>
          <span className="tnum shrink-0 text-sm font-semibold text-ink">
            {moneyOf(meal.cost, meal.recipe.region)}
          </span>
        </div>
        <h2 key={meal.recipe.id} className="surface-enter font-display mt-3 text-xl font-semibold leading-snug [overflow-wrap:anywhere]">
          {meal.recipe.name}
        </h2>
        <p className="tnum mt-1.5 text-sm text-ink-soft">
          {meal.kcal} kcal ·{" "}
          <span className="font-semibold text-brand">{meal.proteinG} g protein</span>
        </p>
      </div>

      <div className="rounded-xl bg-surface-2 px-3.5 py-3">
        <h3 className="text-sm font-semibold text-ink">How much to eat</h3>
        <ul className="tnum mt-1.5 space-y-1 text-sm text-ink-soft">
          {platedPortions(meal).map((portion) => (
            <li key={portion} className="flex items-baseline gap-2 before:size-1.5 before:shrink-0 before:rounded-full before:bg-brand/65">{portion}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-faint">Approximate plated amounts</p>
      </div>

      <div className="mt-auto grid grid-cols-2 items-center gap-2 border-t border-border pt-3">
        <Button
          type="button"
          disabled={logged}
          onClick={onLog}
          className="col-span-2 disabled:bg-surface-2 disabled:text-brand"
          aria-label={logged ? `${SLOT_LABEL[meal.slot]} logged` : `Log ${meal.slot}`}
        >
          {logged ? "Meal logged" : "Log meal"}
        </Button>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={panelId}
          className="min-h-11 justify-self-start text-left text-sm font-semibold text-brand"
        >
          {open ? "Hide recipe" : "How to make it"}
        </button>

        <button
          type="button"
          onClick={onSwap}
          disabled={logged}
          className="flex min-h-11 items-center gap-2 justify-self-end rounded-full border border-border px-3.5 text-sm font-semibold text-ink-soft transition enabled:hover:border-border-strong enabled:hover:text-ink disabled:opacity-50"
        >
          <SwapIcon />
          Swap
        </button>
      </div>

      {open ? (
        <div id={panelId} className="surface-enter border-t border-border pt-3">
          <ul className="space-y-1.5 text-sm text-ink-soft">
            {meal.recipe.ingredients.map((ingredient) => (
              <li key={ingredient.name} className="flex justify-between gap-3">
                <span>{ingredient.name}</span>
                <span className="tnum shrink-0 text-right">
                  <span className="font-medium text-ink">
                    {formatMealIngredient(ingredient, meal.servings)}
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

function describeRules(draft: ReturnType<typeof useDraft>): string {
  const bits: string[] = [];
  if (draft.weightKg) bits.push(`${draft.weightKg} kg`);
  if (draft.activity) bits.push(ACTIVITY_LABELS[draft.activity].toLowerCase());
  if (draft.goal) {
    bits.push(
      { lose: "losing fat", gain: "gaining weight", shape: "building strength", maintain: "maintaining weight" }[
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
