"use client";

import { nutritionFor, searchFoods, type Food } from "@nutrifree/data";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { Button, Card, Chip, SectionTitle } from "./ui";

/**
 * Text logging uses the local food catalog in phase 1.
 */
export function LogFood() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Food | null>(null);
  const addLog = useStore((s) => s.addLog);

  const results = useMemo(() => searchFoods(query, 8), [query]);

  if (selected) {
    return (
      <PortionPicker
        food={selected}
        onCancel={() => setSelected(null)}
        onAdd={(grams) => {
          const nutrition = nutritionFor(selected, grams);
          addLog({
            label: selected.name,
            grams,
            kcal: nutrition.kcal,
            proteinG: nutrition.proteinG,
            fatG: nutrition.fatG,
            carbsG: nutrition.carbsG,
            source: "search",
          });
          setSelected(null);
          setQuery("");
        }}
      />
    );
  }

  return (
    <Card>
      <SectionTitle hint="Search for a food, then choose how much you ate.">
        Log food
      </SectionTitle>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Rice, chicken, daal, banana…"
        aria-label="Search foods"
        className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-base outline-none placeholder:text-ink-faint focus:border-brand"
      />

      {query.trim().length > 0 ? (
        results.length > 0 ? (
          <ul className="mt-3 divide-y divide-border">
            {results.map((food) => (
              <li key={food.id}>
                <button
                  type="button"
                  onClick={() => setSelected(food)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left"
                >
                  <span>
                    <span className="block font-medium">{food.name}</span>
                    <span className="block text-xs text-ink-faint">
                      {food.per100g.kcal} kcal · {food.per100g.proteinG} g protein
                      per 100 g
                    </span>
                  </span>
                  <span aria-hidden className="text-xl text-brand">
                    +
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-ink-soft [overflow-wrap:anywhere]">
            No foods match “{query.trim()}”. Try a simpler name, such as rice or chicken.
          </p>
        )
      ) : null}
    </Card>
  );
}

function PortionPicker({
  food,
  onAdd,
  onCancel,
}: {
  food: Food;
  onAdd: (grams: number) => void;
  onCancel: () => void;
}) {
  const firstPortion = food.portions[0];
  const [amount, setAmount] = useState(String(firstPortion?.grams ?? 100));
  const grams = Number(amount);
  const valid = amount !== "" && Number.isFinite(grams) && grams >= 1 && grams <= 3000;
  const nutrition = valid ? nutritionFor(food, grams) : undefined;

  return (
    <Card>
      <SectionTitle hint={`${food.per100g.kcal} kcal per 100 g`}>
        {food.name}
      </SectionTitle>

      <div className="flex flex-wrap gap-2">
        {food.portions.map((portion) => (
          <Chip
            key={portion.label}
            selected={grams === portion.grams}
            onClick={() => setAmount(String(portion.grams))}
          >
            1 {portion.label}
          </Chip>
        ))}
        <Chip selected={grams === 100} onClick={() => setAmount("100")}>
          100 g
        </Chip>
      </div>

      <form onSubmit={(event) => {
        event.preventDefault();
        if (valid) onAdd(grams);
      }}>
        <label className="mt-4 block text-sm font-medium" htmlFor="grams">
          Amount
        </label>
        <div className="mt-1 flex items-center gap-2">
          <input
            id="grams"
            type="number"
            inputMode="decimal"
            min={1}
            max={3000}
            step="any"
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="min-h-11 w-28 rounded-xl border border-border bg-surface px-3 text-base tabular-nums outline-none focus:border-brand"
          />
          <span className="text-sm text-ink-soft">grams</span>
        </div>

        {nutrition ? <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm tabular-nums">
          <strong>{nutrition.kcal} kcal</strong> · {nutrition.proteinG} g protein ·{" "}
          {nutrition.fatG} g fat · {nutrition.carbsG} g carbs
        </p> : null}

        <div className="mt-4 flex gap-2">
          <Button type="submit" disabled={!valid} className="disabled:opacity-50" full>
            Add to today
          </Button>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
