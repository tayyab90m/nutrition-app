"use client";

import type { Aisle, ShoppingItem } from "@nutrifree/engine";
import { useStore } from "@/lib/store";

const AISLE_LABELS: Record<Aisle, string> = {
  produce: "Produce",
  protein: "Meat, fish and other proteins",
  dairy: "Dairy and alternatives",
  grains: "Grains and bread",
  pantry: "Pantry",
  spices: "Spices",
  frozen: "Frozen",
};

function itemKey({ aisle, name, grams }: ShoppingItem): string {
  return `${aisle}|${name.toLowerCase()}|${grams}`;
}

export function GroceryChecklist({ items, date }: { items: ShoppingItem[]; date: string }) {
  const seed = useStore((state) => state.seed);
  const checklist = useStore((state) => state.shoppingChecklist);
  const checkItem = useStore((state) => state.checkShoppingItem);
  const scope = `${seed}|${date}`;
  const checked = new Set(checklist?.scope === scope ? checklist.checked : []);
  const remaining = items.filter((item) => !checked.has(itemKey(item))).length;
  const aisles = [...new Set(items.map(({ aisle }) => aisle))];

  if (items.length === 0) return null;

  return (
    <details className="rounded-[1.375rem] border border-border bg-surface p-5 shadow-card">
      <summary className="cursor-pointer font-display text-lg font-semibold">
        Grocery checklist <span className="ml-1 text-sm font-normal text-ink-soft">· {remaining} left</span>
      </summary>
      <p className="mt-2 text-sm text-ink-soft">Estimated ingredient amounts for this plan. Check off what you already have or pick up.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {aisles.map((aisle) => (
          <fieldset key={aisle} className="min-w-0 rounded-xl border border-border px-3 pb-2">
            <legend className="px-1 text-sm font-semibold text-ink">{AISLE_LABELS[aisle]}</legend>
            <ul className="divide-y divide-border">
              {items.filter((item) => item.aisle === aisle).map((item) => {
                const key = itemKey(item);
                const done = checked.has(key);
                return (
                  <li key={key}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 py-2 text-sm">
                      <input
                        type="checkbox" checked={done}
                        onChange={(event) => checkItem(scope, key, event.target.checked)}
                        className="size-4 shrink-0 accent-brand"
                      />
                      <span className={done ? "text-ink-faint line-through" : "text-ink"}>{item.name}</span>
                      <span className="ml-auto shrink-0 text-xs text-ink-soft">{item.grams} g</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        ))}
      </div>
    </details>
  );
}
