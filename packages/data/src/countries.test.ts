import { describe, expect, it } from "vitest";
import {
  COUNTRIES,
  countryOf,
  cuisineFor,
  hasOwnCuisine,
  poolRegionFor,
  recipesForCountry,
  searchCountries,
  servedCuisineFor,
} from "./countries";

describe("COUNTRIES", () => {
  it("covers the launch regions and the ones people asked for", () => {
    const codes = new Set(COUNTRIES.map((c) => c.code));
    for (const code of ["PK", "GB", "IN", "AE", "AU", "US", "SA", "BD"]) {
      expect(codes, code).toContain(code);
    }
    expect(COUNTRIES.length).toBeGreaterThan(150);
  });

  it("has no duplicate codes", () => {
    const codes = COUNTRIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("gives every country a currency and a cuisine", () => {
    for (const country of COUNTRIES) {
      expect(country.currency, country.name).toMatch(/^[A-Z]{3}$/);
      expect(country.cuisine, country.name).toBeTruthy();
    }
  });

  it("falls back to Pakistan for an unknown code rather than throwing", () => {
    expect(countryOf("ZZ").code).toBe("PK");
    expect(countryOf(undefined).code).toBe("PK");
  });
});

describe("searchCountries", () => {
  it("says nothing until there is enough to go on", () => {
    expect(searchCountries("")).toEqual([]);
    expect(searchCountries("u")).toEqual([]);
  });

  it("suggests from two characters", () => {
    const names = searchCountries("pa").map((c) => c.name);
    expect(names).toContain("Pakistan");
  });

  it("matches a word inside the name", () => {
    expect(searchCountries("king").map((c) => c.name)).toContain(
      "United Kingdom",
    );
  });

  it("takes an ISO code exactly", () => {
    expect(searchCountries("ae")[0]?.code).toBe("AE");
  });

  it("is case-insensitive and ignores stray spacing", () => {
    expect(searchCountries("  InDi  ").map((c) => c.name)).toContain("India");
  });
});

describe("cuisine mapping", () => {
  it("knows which countries have dishes of their own", () => {
    expect(hasOwnCuisine("PK")).toBe(true);
    expect(hasOwnCuisine("IN")).toBe(false);
    expect(hasOwnCuisine("GB")).toBe(true);
    expect(hasOwnCuisine("AE")).toBe(false);
    expect(hasOwnCuisine("SA")).toBe(true);
    expect(hasOwnCuisine("JP")).toBe(true);
  });

  it("serves a cuisine we actually have, whatever the country", () => {
    for (const country of COUNTRIES) {
      const served = servedCuisineFor(country.code);
      expect(["south-asia", "europe", "middle-east", "east-asia"], country.name).toContain(served);
    }
  });

  it("never leaves a country without dishes to plan from", () => {
    for (const country of COUNTRIES) {
      expect(recipesForCountry(country.code).length, country.name).toBeGreaterThan(
        10,
      );
    }
  });

  it("uses dedicated menus and labels fallback catalogs", () => {
    expect(cuisineFor("AE")).toBe("middle-east");
    expect(poolRegionFor("AE")).toBe("SA");
    expect(recipesForCountry("SA").map((r) => r.id)).toContain("sa-chicken-kabsa");
    expect(recipesForCountry("JP").map((r) => r.id)).toContain("jp-oyakodon");
    expect(recipesForCountry("PK").map((r) => r.id)).not.toContain("sa-chicken-kabsa");
    expect(recipesForCountry("AU")[0]?.region).toBe("GB");
    expect(recipesForCountry("US")[0]?.region).toBe("GB");
  });
});

describe("poolRegionFor", () => {
  it("agrees with recipesForCountry for every country", () => {
    // If these disagree the solver is handed dishes it then filters all of
    // out, and the user gets "no meals" with no explanation.
    for (const country of COUNTRIES) {
      const region = poolRegionFor(country.code);
      const pool = recipesForCountry(country.code);
      expect(pool.length, country.name).toBeGreaterThan(0);
      expect(
        pool.every((r) => r.region === region),
        country.name,
      ).toBe(true);
    }
  });
});
