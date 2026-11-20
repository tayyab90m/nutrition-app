/** Launch regions for phase 1 (AGENTS.md). More are added by adding a pool. */
export interface Region {
  code: string;
  name: string;
  currency: string;
  symbol: string;
  locale: string;
  /** Typical daily food spend per person, used as the slider default. */
  defaultDailyBudget: number;
  budgetRange: { min: number; max: number; step: number };
}

export const REGIONS: Record<string, Region> = {
  PK: {
    code: "PK",
    name: "Pakistan",
    currency: "PKR",
    symbol: "Rs",
    locale: "en-PK",
    defaultDailyBudget: 600,
    budgetRange: { min: 150, max: 3000, step: 50 },
  },
  GB: {
    code: "GB",
    name: "United Kingdom",
    currency: "GBP",
    symbol: "£",
    locale: "en-GB",
    defaultDailyBudget: 6,
    budgetRange: { min: 2, max: 30, step: 0.5 },
  },
  SA: {
    code: "SA",
    name: "Saudi Arabia",
    currency: "SAR",
    symbol: "SAR ",
    locale: "en-SA",
    defaultDailyBudget: 26,
    budgetRange: { min: 8, max: 120, step: 1 },
  },
  JP: {
    code: "JP",
    name: "Japan",
    currency: "JPY",
    symbol: "¥",
    locale: "ja-JP",
    defaultDailyBudget: 1450,
    budgetRange: { min: 400, max: 6000, step: 50 },
  },
};

export const DEFAULT_REGION = "PK";

export function regionOf(code: string | undefined): Region {
  return REGIONS[code ?? ""] ?? (REGIONS[DEFAULT_REGION] as Region);
}

export function formatMoney(amount: number, region: Region): string {
  const decimals = ["PKR", "JPY"].includes(region.currency) ? 0 : 2;
  return `${region.symbol}${amount.toFixed(decimals)}`;
}

/** Best-effort region from the browser's time zone or locale. Never blocking. */
export function guessRegion(input: {
  timeZone?: string;
  locale?: string;
}): string {
  const zone = input.timeZone ?? "";
  if (zone.includes("Karachi") || zone.includes("Islamabad")) return "PK";
  if (zone.includes("London") || zone.includes("Belfast")) return "GB";
  if (zone === "Asia/Riyadh") return "SA";
  if (zone === "Asia/Tokyo") return "JP";
  const locale = (input.locale ?? "").toUpperCase();
  for (const code of Object.keys(REGIONS)) {
    if (locale.endsWith(`-${code}`)) return code;
  }
  return DEFAULT_REGION;
}
