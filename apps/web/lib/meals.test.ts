import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Meals } from "@/components/Meals";
import { derive, useDerived } from "./derive";
import type { Draft } from "./onboarding";
import { useDraft } from "./store";
import { moneyOf, TIER_LABEL } from "./tiers";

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
    expect(derived.day?.meals).toHaveLength(3);
    for (const meal of derived.day?.meals ?? []) {
      const cost = moneyOf(meal.cost, region);
      expect(cost).toMatch(new RegExp(`^${symbol}`));
      expect(html).toContain(`${cost} · ${meal.kcal} kcal`);
    }
  });
});
