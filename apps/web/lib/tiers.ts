import { formatMoney, poolRegionFor, regionOf, type Region } from "@nutrifree/data";
import type { Tier } from "@nutrifree/engine";

/** The three real price choices. Ids match `packages/engine` exactly. */
export const TIERS: readonly Tier[] = ["economic", "medium", "premium"];

export const TIER_LABEL: Record<Tier, string> = {
  economic: "Economic",
  medium: "Medium",
  premium: "Premium",
};

export function isTier(value: unknown): value is Tier {
  return value === "economic" || value === "medium" || value === "premium";
}

/**
 * Dish costs are quoted in the pool's currency (Rs for the South Asian
 * pool, £ for the European one), not the shopper's local currency.
 */
export function pricingRegionOf(countryCode: string): Region {
  return regionOf(poolRegionFor(countryCode));
}

export function moneyOf(amount: number, countryCode: string): string {
  return formatMoney(amount, pricingRegionOf(countryCode));
}
