import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { recipeById } from "@nutrifree/data";
import { describe, expect, it, vi } from "vitest";
import { Meals } from "@/components/Meals";
import { derive, useDerived } from "./derive";
import type { Draft } from "./onboarding";
import { formatMealIngredient } from "./plated-portions";
import { useDraft } from "./store";
import { moneyOf, TIER_LABEL, TIERS } from "./tiers";

vi.mock("./derive", async (importOriginal) => ({
  ...await importOriginal<typeof import("./derive")>(),
  useDerived: vi.fn(),
}));

vi.mock("./store", async (importOriginal) => {
  const { useStore, ...store } = await importOriginal<typeof import("./store")>();
  return {
    ...store,
    useDraft: vi.fn(),
    useHydrated: () => true,
    useStore: (selector: Parameters<typeof useStore>[0]) => selector(useStore.getState()),
  };
});

describe("Meals planner", () => {
  it.each([
    { region: "PK", symbol: "Rs", tier: "economic" },
    { region: "GB", symbol: "£", tier: "premium" },
    { region: "SA", symbol: "SAR ", tier: "medium" },
    { region: "JP", symbol: "¥", tier: "economic" },
  ] as const)("shows three tier choices and $symbol per meal for $region", ({ region, symbol, tier }) => {
    const draft: Draft = {
      region,
      sex: "male",
      age: 30,
      heightCm: 172,
      weightKg: 78,
      activity: "moderate",
      goal: "maintain",
      dietary: {},
    };
    const derived = derive(draft, {
      seed: "meals-page",
      excludedRecipeIds: [],
      dayNonce: 0,
      recentBySlot: {},
      tier,
    });
    vi.mocked(useDerived).mockReturnValue(derived);
    vi.mocked(useDraft).mockReturnValue(draft);

    const html = renderToStaticMarkup(createElement(Meals));
    expect(html).toContain('aria-label="Price tier"');
    for (const label of Object.values(TIER_LABEL)) {
      expect(html).toContain(`>${label}</span>`);
    }
    expect(html).toMatch(new RegExp(`aria-pressed="true"[^>]*><span[^>]*>${TIER_LABEL[tier]}</span>`));
    expect(html).toContain(`translateX(${TIERS.indexOf(tier) * 100}%)`);
    expect(derived.day?.meals).toHaveLength(4);
    expect(html).toContain(">Snack</span>");
    expect(html).toContain("2.75 L of fluids");
    for (const meal of derived.day?.meals ?? []) {
      const cost = moneyOf(meal.cost, region);
      expect(cost).toMatch(new RegExp(`^${symbol}`));
      expect(html).toContain(`>${cost}</span>`);
      expect(html).toContain(`${meal.kcal} kcal`);
    }
    expect(html).toContain(">Breakfast</span>");

    const day = derived.day;
    if (!day) throw new Error("Expected a day plan");
    const samples = [
      ["pk-paneer-curry", 1, ["1 plate of paneer salan", "2 rotis"]],
      ["pk-paneer-curry", 1.25, ["1¼ plates of paneer salan", "2½ rotis"]],
      ["pk-chana-aloo-breakfast", 1.25, ["1¼ bowls of cooked rice"]],
      ["pk-chicken-karahi", 1, ["1 plate of chicken karahi", "2 rotis"]],
      ["gb-pb-toast", 1, ["2 slices of toast with peanut butter"]],
      ["gb-eggs-avocado-toast", 1, ["3 eggs"]],
      ["gb-eggs-avocado-toast", 1.75, ["About 5 eggs", "About 5 slices of avocado toast"]],
      ["pk-yogurt-bowl", 1.75, ["840 g of yogurt with fruit"]],
      ["pk-chikki", 1.5, ["60 g of peanut chikki", "375 mL of milk"]],
      ["jp-mandarin-yogurt", 1.5, ["150 mL of unsweetened mandarin juice", "278 g of plain yogurt"]],
      ["sa-date-almonds", 1, ["25 g of pitted dates", "22 g of unsalted almonds"]],
    ] as const;
    for (const [id, servings, portions] of samples) {
      const recipe = recipeById(id);
      if (!recipe) throw new Error(`Missing recipe ${id}`);
      const [meal] = day.meals;
      if (!meal) throw new Error("Expected a planned meal");
      vi.mocked(useDerived).mockReturnValue({
        ...derived,
        day: { ...day, meals: [{ ...meal, recipe, servings }] },
      });
      const html = renderToStaticMarkup(createElement(Meals));
      const start = html.indexOf(`id="${meal.slot}"`);
      const card = html.slice(start, html.indexOf("</section>", start));
      expect(card).toContain("How much to eat");
      for (const portion of portions) expect(card).toContain(`>${portion}</li>`);
      expect(card).not.toContain("Atta (wholemeal flour)");
      expect(card).not.toContain("Rice (dry)");
      expect(card).toContain("How to make it");
    }
  });
});

it("displays recipe milk in millilitres or litres", () => {
  const milk = { name: "Milk", grams: 300, aisle: "dairy" } as const;
  expect(formatMealIngredient(milk, 1.75)).toBe("525 mL");
  expect(formatMealIngredient(milk, 4)).toBe("1.2 L");
});
