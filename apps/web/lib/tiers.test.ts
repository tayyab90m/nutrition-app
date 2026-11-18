import { describe, expect, it } from "vitest";
import { isTier, moneyOf, pricingRegionOf, TIER_LABEL, TIERS } from "./tiers";

describe("budget tiers", () => {
  it("uses the engine's three ids, labelled in title case", () => {
    expect(TIERS).toEqual(["economic", "medium", "premium"]);
    expect(TIER_LABEL.economic).toBe("Economic");
    expect(TIER_LABEL.medium).toBe("Medium");
    expect(TIER_LABEL.premium).toBe("Premium");
  });

  it("quotes South Asian pool dishes in Rs, European ones in £", () => {
    expect(pricingRegionOf("PK").symbol).toBe("Rs");
    expect(pricingRegionOf("IN").symbol).toBe("Rs");
    expect(moneyOf(150, "PK")).toBe("Rs150");

    expect(pricingRegionOf("GB").symbol).toBe("£");
    expect(pricingRegionOf("US").symbol).toBe("£");
    expect(moneyOf(2.5, "GB")).toBe("£2.50");
  });

  it("rejects anything that is not an engine tier", () => {
    expect(isTier("economic")).toBe(true);
    expect(isTier("budget")).toBe(false);
    expect(isTier("Economic")).toBe(false);
  });
});
