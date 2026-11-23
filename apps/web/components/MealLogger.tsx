"use client";

import { recipeServingGrams, recipesForCountry } from "@nutrifree/data";
import { matchesDietary, SLOT_SHARE, type DayPlan, type DietaryRules, type Recipe } from "@nutrifree/engine";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useStore, type FoodLogEntry } from "@/lib/store";
import { LogFood } from "./LogFood";
import { Button, Card, Pill, SectionTitle } from "./ui";

export function MealLogger({
  region, day, dietary, dailyCalories, date,
}: {
  region: string;
  day?: DayPlan;
  dietary?: DietaryRules;
  dailyCalories: number;
  date: string;
}) {
  const dialogId = useId();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string>();
  const [added, setAdded] = useState<{ name: string; count: number }>();
  const addLog = useStore((s) => s.addLog);
  const logs = useStore((s) => s.logs);
  const recent = useMemo(() => {
    const entries = new Map<string, FoodLogEntry>();
    const prior = logs.filter((log) => log.date < date).reverse()
      .sort((a, b) => b.date.localeCompare(a.date));
    for (const log of prior) {
      const name = log.label.trim().toLowerCase();
      if (!entries.has(name)) entries.set(name, log);
      if (entries.size === 4) break;
    }
    return [...entries.values()];
  }, [date, logs]);
  const excludedRecipeIds = useStore((s) => s.excludedRecipeIds);
  const search = query.trim().toLowerCase();
  const recommended = new Set(day?.meals.map(({ recipe }) => recipe.id));

  const meals = open ? recipesForCountry(region)
    .filter(({ name, slots }) => name.toLowerCase().includes(search) ||
      slots.some((slot) => slot.includes(search)))
    .sort((a, b) => Number(recommended.has(b.id)) - Number(recommended.has(a.id)) ||
      a.name.localeCompare(b.name)) : [];

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  function announce(name: string) {
    setAdded((previous) => ({ name, count: (previous?.count ?? 0) + 1 }));
  }

  return (
    <div className="min-w-0 space-y-3">
      <Card className="dashboard-logger">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <SectionTitle hint="Choose a meal and log the portion you ate.">Add meals</SectionTitle>
          <Button
            type="button"
            aria-controls={dialogId}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            Show all meals
          </Button>
        </div>
        {added && !open ? <p key={added.count} role="status" className="text-sm text-brand">Added {added.name} to today.</p> : null}

        {recent.length > 0 ? (
          <details className="mb-4 rounded-xl bg-surface-2">
            <summary className="cursor-pointer px-3 py-3 text-sm font-semibold">Recently logged</summary>
            <ul className="divide-y divide-border px-3">
              {recent.map(({ id, label, grams, kcal, proteinG, fatG, carbsG, source }) => (
                <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium [overflow-wrap:anywhere]">{label}</p>
                    <p className="text-xs text-ink-soft">{grams} g · {kcal} kcal</p>
                  </div>
                  <Button
                    variant="ghost"
                    aria-label={`Log ${label} again`}
                    onClick={() => {
                      addLog({ label, grams, kcal, proteinG, fatG, carbsG, source: source === "plan" ? "manual" : source });
                      announce(label);
                    }}
                  >
                    Log again
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </Card>
      <dialog
        id={dialogId}
        ref={dialog}
        aria-labelledby={titleId}
        className="meal-dialog"
        onClose={() => { setOpen(false); setSelected(undefined); setQuery(""); }}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        {open ? (
          <div className="flex max-h-[85dvh] flex-col">
            <header className="dashboard-hero space-y-3 border-b border-border p-4 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id={titleId} className="font-display text-xl font-semibold">Choose a meal</h2>
                  <p className="mt-1 text-sm text-ink-soft">Pick a dish and log the portion you ate.</p>
                </div>
                <Button type="button" variant="ghost" aria-label="Close meal catalog"
                  className="min-w-12 px-0" onClick={() => dialog.current?.close()}>
                  <span aria-hidden="true" className="text-xl">×</span>
                </Button>
              </div>
              <label className="sr-only" htmlFor={`${dialogId}-search`}>Search meals</label>
              <input
                id={`${dialogId}-search`}
                type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by dish or meal time"
                className="min-h-11 w-full rounded-xl border border-border-strong bg-surface px-3 text-base"
              />
              <p className="text-sm text-ink-soft">
                Recommended dishes are on today’s plan. Calorie labels compare one serving with its meal-time target.
              </p>
              {added ? <p key={added.count} role="status" className="text-sm font-medium text-brand">Added {added.name} to today.</p> : null}
            </header>
            <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:px-6">
              {meals.length > 0 ? (
                <ul aria-label="Meal catalog" className="grid gap-2">
                  {meals.map((recipe) => {
                    const fitsRules = matchesDietary(recipe, { ...dietary, excludedRecipeIds });
                    const mealCalories = dailyCalories * Math.max(...recipe.slots.map((slot) => SLOT_SHARE[slot]));
                    const isRecommended = fitsRules && recommended.has(recipe.id);
                    const higherEnergy = recipe.perServing.kcal > mealCalories;
                    const label = !fitsRules ? "Outside your food preferences" : isRecommended
                      ? "Recommended for you"
                      : higherEnergy ? "Higher-energy serving" : "Within meal calorie target";
                    const tone = !fitsRules ? "danger" : isRecommended ? "brand" : higherEnergy ? "accent" : "neutral";

                    return (
                      <li key={recipe.id} className="space-y-3 rounded-xl border border-border bg-surface px-3 py-3 transition-colors hover:border-brand-border sm:px-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-2">
                            <p className="font-medium [overflow-wrap:anywhere]">{recipe.name}</p>
                            <Pill tone={tone}>{label}</Pill>
                            <p className="text-xs text-ink-soft">
                              {recipe.perServing.kcal} kcal · {recipe.perServing.proteinG} g protein per serving
                            </p>
                          </div>
                          <Button
                            type="button" variant="secondary" aria-label={`Add ${recipe.name}`} className="min-h-10 px-3"
                            aria-expanded={selected === recipe.id}
                            onClick={() => setSelected(selected === recipe.id ? undefined : recipe.id)}
                          >
                            Add
                          </Button>
                        </div>
                        {selected === recipe.id ? (
                          <MealPortion
                            recipe={recipe}
                            onAdd={(servings) => {
                              const per = recipe.perServing;
                              addLog({
                                label: recipe.name,
                                grams: Math.round(recipeServingGrams(recipe) * servings),
                                kcal: Math.round(per.kcal * servings),
                                proteinG: Math.round(per.proteinG * servings * 10) / 10,
                                fatG: Math.round(per.fatG * servings * 10) / 10,
                                carbsG: Math.round(per.carbsG * servings * 10) / 10,
                                source: "manual",
                              });
                              setSelected(undefined);
                              announce(recipe.name);
                            }}
                          />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-sm text-ink-soft">No meals match your search.</p>}
            </div>
          </div>
        ) : null}
      </dialog>
      <details className="rounded-2xl border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Log an individual food</summary>
        <LogFood />
      </details>
    </div>
  );
}

function MealPortion({ recipe, onAdd }: { recipe: Recipe; onAdd: (servings: number) => void }) {
  const [amount, setAmount] = useState("1");
  const servings = Number(amount);
  const valid = servings >= 0.25 && servings <= 10 && Number.isInteger(servings * 4);

  return (
    <form
      aria-label={`Portion for ${recipe.name}`}
      className="flex flex-wrap items-end gap-3 rounded-xl bg-surface-2 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onAdd(servings);
      }}
    >
      <label className="text-sm font-medium">
        Servings
        <input
          type="number" inputMode="decimal" min={0.25} max={10} step={0.25} required
          value={amount} onChange={(event) => setAmount(event.target.value)}
          className="mt-1 block min-h-11 w-24 rounded-xl border border-border bg-surface px-3 text-base"
        />
      </label>
      <Button type="submit" disabled={!valid}>Add to today</Button>
      {valid ? (
        <p className="basis-full text-xs text-ink-soft">
          About {Math.round(recipeServingGrams(recipe) * servings)} g · {Math.round(recipe.perServing.kcal * servings)} kcal
        </p>
      ) : null}
    </form>
  );
}
