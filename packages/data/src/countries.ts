import type { Recipe } from "@nutrifree/engine";
import { ALL_RECIPES } from "./pool";

/**
 * Every country, and the cuisine we plan meals from for it.
 *
 * The recipe pools are regional, not national: there will never be a pool per
 * country, and pretending otherwise would mean either 195 thin pools or
 * telling someone in Nepal that we have Nepali dishes when we have Pakistani
 * ones. So a country picks a cuisine, a cuisine picks a pool, and the UI says
 * plainly which cuisine it is showing when it is not the country's own.
 */
export type Cuisine =
  | "south-asia"
  | "middle-east"
  | "east-asia"
  | "southeast-asia"
  | "africa"
  | "europe"
  | "north-america"
  | "latin-america"
  | "oceania";

export interface Country {
  /** ISO 3166-1 alpha-2. */
  code: string;
  name: string;
  /** ISO 4217, for the budget the user states. */
  currency: string;
  cuisine: Cuisine;
}

/** Which pool's dishes a cuisine is served from today. */
const POOL_FOR_CUISINE: Record<Cuisine, string> = {
  // Written pools.
  "south-asia": "PK",
  europe: "GB",
  // No pool of their own yet. Rice-and-spice cuisines are served the South
  // Asian pool; the rest the European one. Both are a stand-in, and the UI
  // says so rather than passing them off as local.
  "middle-east": "PK",
  "east-asia": "PK",
  "southeast-asia": "PK",
  africa: "PK",
  "north-america": "GB",
  "latin-america": "GB",
  oceania: "GB",
};

/** Cuisines we have actually written dishes for. */
export const CUISINES_WITH_POOLS: Cuisine[] = ["south-asia", "europe"];

export const CUISINE_LABELS: Record<Cuisine, string> = {
  "south-asia": "South Asian",
  "middle-east": "Middle Eastern",
  "east-asia": "East Asian",
  "southeast-asia": "South East Asian",
  africa: "African",
  europe: "European",
  "north-america": "North American",
  "latin-america": "Latin American",
  oceania: "Australian and New Zealand",
};

type Row = [code: string, name: string, currency: string, cuisine: Cuisine];

const ROWS: Row[] = [
  // South Asia
  ["PK", "Pakistan", "PKR", "south-asia"],
  ["IN", "India", "INR", "south-asia"],
  ["BD", "Bangladesh", "BDT", "south-asia"],
  ["LK", "Sri Lanka", "LKR", "south-asia"],
  ["NP", "Nepal", "NPR", "south-asia"],
  ["AF", "Afghanistan", "AFN", "south-asia"],
  ["BT", "Bhutan", "BTN", "south-asia"],
  ["MV", "Maldives", "MVR", "south-asia"],

  // Middle East
  ["AE", "United Arab Emirates", "AED", "middle-east"],
  ["SA", "Saudi Arabia", "SAR", "middle-east"],
  ["QA", "Qatar", "QAR", "middle-east"],
  ["KW", "Kuwait", "KWD", "middle-east"],
  ["BH", "Bahrain", "BHD", "middle-east"],
  ["OM", "Oman", "OMR", "middle-east"],
  ["JO", "Jordan", "JOD", "middle-east"],
  ["LB", "Lebanon", "LBP", "middle-east"],
  ["IQ", "Iraq", "IQD", "middle-east"],
  ["IR", "Iran", "IRR", "middle-east"],
  ["IL", "Israel", "ILS", "middle-east"],
  ["PS", "Palestine", "ILS", "middle-east"],
  ["SY", "Syria", "SYP", "middle-east"],
  ["YE", "Yemen", "YER", "middle-east"],
  ["TR", "Türkiye", "TRY", "middle-east"],

  // East Asia
  ["CN", "China", "CNY", "east-asia"],
  ["JP", "Japan", "JPY", "east-asia"],
  ["KR", "South Korea", "KRW", "east-asia"],
  ["KP", "North Korea", "KPW", "east-asia"],
  ["TW", "Taiwan", "TWD", "east-asia"],
  ["HK", "Hong Kong", "HKD", "east-asia"],
  ["MO", "Macao", "MOP", "east-asia"],
  ["MN", "Mongolia", "MNT", "east-asia"],

  // South East Asia
  ["ID", "Indonesia", "IDR", "southeast-asia"],
  ["MY", "Malaysia", "MYR", "southeast-asia"],
  ["SG", "Singapore", "SGD", "southeast-asia"],
  ["TH", "Thailand", "THB", "southeast-asia"],
  ["VN", "Vietnam", "VND", "southeast-asia"],
  ["PH", "Philippines", "PHP", "southeast-asia"],
  ["MM", "Myanmar", "MMK", "southeast-asia"],
  ["KH", "Cambodia", "KHR", "southeast-asia"],
  ["LA", "Laos", "LAK", "southeast-asia"],
  ["BN", "Brunei", "BND", "southeast-asia"],
  ["TL", "Timor-Leste", "USD", "southeast-asia"],

  // Central Asia and the Caucasus
  ["KZ", "Kazakhstan", "KZT", "middle-east"],
  ["UZ", "Uzbekistan", "UZS", "middle-east"],
  ["TM", "Turkmenistan", "TMT", "middle-east"],
  ["TJ", "Tajikistan", "TJS", "middle-east"],
  ["KG", "Kyrgyzstan", "KGS", "middle-east"],
  ["AZ", "Azerbaijan", "AZN", "middle-east"],
  ["AM", "Armenia", "AMD", "middle-east"],
  ["GE", "Georgia", "GEL", "middle-east"],

  // Africa
  ["NG", "Nigeria", "NGN", "africa"],
  ["EG", "Egypt", "EGP", "africa"],
  ["ZA", "South Africa", "ZAR", "africa"],
  ["KE", "Kenya", "KES", "africa"],
  ["ET", "Ethiopia", "ETB", "africa"],
  ["GH", "Ghana", "GHS", "africa"],
  ["TZ", "Tanzania", "TZS", "africa"],
  ["UG", "Uganda", "UGX", "africa"],
  ["MA", "Morocco", "MAD", "africa"],
  ["DZ", "Algeria", "DZD", "africa"],
  ["TN", "Tunisia", "TND", "africa"],
  ["LY", "Libya", "LYD", "africa"],
  ["SD", "Sudan", "SDG", "africa"],
  ["SN", "Senegal", "XOF", "africa"],
  ["CI", "Côte d'Ivoire", "XOF", "africa"],
  ["CM", "Cameroon", "XAF", "africa"],
  ["ZW", "Zimbabwe", "ZWL", "africa"],
  ["ZM", "Zambia", "ZMW", "africa"],
  ["RW", "Rwanda", "RWF", "africa"],
  ["BW", "Botswana", "BWP", "africa"],
  ["NA", "Namibia", "NAD", "africa"],
  ["MZ", "Mozambique", "MZN", "africa"],
  ["AO", "Angola", "AOA", "africa"],
  ["MW", "Malawi", "MWK", "africa"],
  ["MU", "Mauritius", "MUR", "africa"],
  ["SO", "Somalia", "SOS", "africa"],
  ["ML", "Mali", "XOF", "africa"],
  ["BF", "Burkina Faso", "XOF", "africa"],
  ["NE", "Niger", "XOF", "africa"],
  ["TD", "Chad", "XAF", "africa"],
  ["GN", "Guinea", "GNF", "africa"],
  ["BJ", "Benin", "XOF", "africa"],
  ["TG", "Togo", "XOF", "africa"],
  ["TD", "Chad", "XAF", "africa"],
  ["CD", "DR Congo", "CDF", "africa"],
  ["CG", "Congo", "XAF", "africa"],
  ["GA", "Gabon", "XAF", "africa"],
  ["MG", "Madagascar", "MGA", "africa"],

  // Europe
  ["GB", "United Kingdom", "GBP", "europe"],
  ["IE", "Ireland", "EUR", "europe"],
  ["FR", "France", "EUR", "europe"],
  ["DE", "Germany", "EUR", "europe"],
  ["ES", "Spain", "EUR", "europe"],
  ["IT", "Italy", "EUR", "europe"],
  ["PT", "Portugal", "EUR", "europe"],
  ["NL", "Netherlands", "EUR", "europe"],
  ["BE", "Belgium", "EUR", "europe"],
  ["LU", "Luxembourg", "EUR", "europe"],
  ["CH", "Switzerland", "CHF", "europe"],
  ["AT", "Austria", "EUR", "europe"],
  ["SE", "Sweden", "SEK", "europe"],
  ["NO", "Norway", "NOK", "europe"],
  ["DK", "Denmark", "DKK", "europe"],
  ["FI", "Finland", "EUR", "europe"],
  ["IS", "Iceland", "ISK", "europe"],
  ["PL", "Poland", "PLN", "europe"],
  ["CZ", "Czechia", "CZK", "europe"],
  ["SK", "Slovakia", "EUR", "europe"],
  ["HU", "Hungary", "HUF", "europe"],
  ["RO", "Romania", "RON", "europe"],
  ["BG", "Bulgaria", "BGN", "europe"],
  ["GR", "Greece", "EUR", "europe"],
  ["HR", "Croatia", "EUR", "europe"],
  ["SI", "Slovenia", "EUR", "europe"],
  ["RS", "Serbia", "RSD", "europe"],
  ["BA", "Bosnia and Herzegovina", "BAM", "europe"],
  ["MK", "North Macedonia", "MKD", "europe"],
  ["AL", "Albania", "ALL", "europe"],
  ["ME", "Montenegro", "EUR", "europe"],
  ["UA", "Ukraine", "UAH", "europe"],
  ["BY", "Belarus", "BYN", "europe"],
  ["RU", "Russia", "RUB", "europe"],
  ["MD", "Moldova", "MDL", "europe"],
  ["LT", "Lithuania", "EUR", "europe"],
  ["LV", "Latvia", "EUR", "europe"],
  ["EE", "Estonia", "EUR", "europe"],
  ["CY", "Cyprus", "EUR", "europe"],
  ["MT", "Malta", "EUR", "europe"],

  // North America
  ["US", "United States", "USD", "north-america"],
  ["CA", "Canada", "CAD", "north-america"],

  // Latin America and the Caribbean
  ["MX", "Mexico", "MXN", "latin-america"],
  ["BR", "Brazil", "BRL", "latin-america"],
  ["AR", "Argentina", "ARS", "latin-america"],
  ["CL", "Chile", "CLP", "latin-america"],
  ["CO", "Colombia", "COP", "latin-america"],
  ["PE", "Peru", "PEN", "latin-america"],
  ["VE", "Venezuela", "VES", "latin-america"],
  ["EC", "Ecuador", "USD", "latin-america"],
  ["BO", "Bolivia", "BOB", "latin-america"],
  ["PY", "Paraguay", "PYG", "latin-america"],
  ["UY", "Uruguay", "UYU", "latin-america"],
  ["CR", "Costa Rica", "CRC", "latin-america"],
  ["PA", "Panama", "PAB", "latin-america"],
  ["GT", "Guatemala", "GTQ", "latin-america"],
  ["HN", "Honduras", "HNL", "latin-america"],
  ["SV", "El Salvador", "USD", "latin-america"],
  ["NI", "Nicaragua", "NIO", "latin-america"],
  ["CU", "Cuba", "CUP", "latin-america"],
  ["DO", "Dominican Republic", "DOP", "latin-america"],
  ["JM", "Jamaica", "JMD", "latin-america"],
  ["TT", "Trinidad and Tobago", "TTD", "latin-america"],
  ["HT", "Haiti", "HTG", "latin-america"],
  ["BS", "Bahamas", "BSD", "latin-america"],
  ["BB", "Barbados", "BBD", "latin-america"],
  ["GY", "Guyana", "GYD", "latin-america"],
  ["SR", "Suriname", "SRD", "latin-america"],
  ["BZ", "Belize", "BZD", "latin-america"],

  // Oceania
  ["AU", "Australia", "AUD", "oceania"],
  ["NZ", "New Zealand", "NZD", "oceania"],
  ["FJ", "Fiji", "FJD", "oceania"],
  ["PG", "Papua New Guinea", "PGK", "oceania"],
  ["SB", "Solomon Islands", "SBD", "oceania"],
  ["VU", "Vanuatu", "VUV", "oceania"],
  ["WS", "Samoa", "WST", "oceania"],
  ["TO", "Tonga", "TOP", "oceania"],
];

/** Every country, de-duplicated by code and sorted by name. */
export const COUNTRIES: Country[] = Object.values(
  ROWS.reduce<Record<string, Country>>((acc, [code, name, currency, cuisine]) => {
    acc[code] = { code, name, currency, cuisine };
    return acc;
  }, {}),
).sort((a, b) => a.name.localeCompare(b.name));

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

export const DEFAULT_COUNTRY = "PK";

export function countryOf(code: string | undefined): Country {
  return BY_CODE.get((code ?? "").toUpperCase()) ?? BY_CODE.get(DEFAULT_COUNTRY)!;
}

/**
 * Type-ahead over country names. Two characters is enough to start, which is
 * also exactly an ISO code, so "ae" offers both the code match and Ireland.
 */
export function searchCountries(query: string, limit = 8): Country[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const scored: { country: Country; score: number }[] = [];
  for (const country of COUNTRIES) {
    const name = country.name.toLowerCase();
    let score = 0;
    if (country.code.toLowerCase() === q) score = 100;
    else if (name === q) score = 95;
    else if (name.startsWith(q)) score = 80;
    // A word inside the name: "king" finds "United Kingdom".
    else if (name.split(/[\s-]+/).some((w) => w.startsWith(q))) score = 65;
    else if (name.includes(q)) score = 50;
    if (score > 0) scored.push({ country, score });
  }

  return scored
    .sort(
      (a, b) => b.score - a.score || a.country.name.localeCompare(b.country.name),
    )
    .slice(0, limit)
    .map((s) => s.country);
}

/** The cuisine a country's meals are planned from. */
export function cuisineFor(code: string | undefined): Cuisine {
  return countryOf(code).cuisine;
}

/**
 * True when we have written dishes for this country's own cuisine. False means
 * the meals come from a neighbouring cuisine, and the UI must say so.
 */
export function hasOwnCuisine(code: string | undefined): boolean {
  return CUISINES_WITH_POOLS.includes(cuisineFor(code));
}

/** The cuisine actually being served for a country. */
export function servedCuisineFor(code: string | undefined): Cuisine {
  const pool = POOL_FOR_CUISINE[cuisineFor(code)];
  return pool === "PK" ? "south-asia" : "europe";
}

/**
 * The region code of the pool a country is served from, which is what the
 * solver filters recipes on. It must agree with `recipesForCountry`: hand the
 * solver GB dishes and a region of "AU" and it matches nothing.
 */
export function poolRegionFor(code: string | undefined): string {
  return POOL_FOR_CUISINE[cuisineFor(code)];
}

/** The dishes to plan from for a country. Never empty. */
export function recipesForCountry(code: string | undefined): Recipe[] {
  const pool = POOL_FOR_CUISINE[cuisineFor(code)];
  return ALL_RECIPES.filter((r) => r.region === pool);
}
