import { buildRecipes } from "./build";

// Seed estimates for home-cooked portions and ingredient costs.
export const GB_EXTRAS = buildRecipes(
  { region: "GB", currency: "GBP", cuisine: "British" },
  [
    {
      id: "gb-apple-almonds",
      name: "Apple and unsalted almonds",
      slots: ["snack"],
      tier: "economic",
      kcal: 223, p: 5, f: 11, c: 26, cost: 0.75,
      vegan: true,
      allergens: ["nuts"],
      ing: [
        ["Apple", 150, "produce"],
        ["Unsalted almonds", 22, "pantry"],
      ],
      method: ["Slice the apple and serve with the measured unsalted almonds."],
    },
    {
      id: "gb-walnut-raisin",
      name: "Walnuts and raisins",
      slots: ["snack"],
      tier: "medium",
      kcal: 225, p: 4, f: 13, c: 23, cost: 1.2,
      vegan: true,
      allergens: ["nuts"],
      ing: [
        ["Unsalted walnuts", 20, "pantry"],
        ["Raisins", 25, "pantry"],
      ],
      method: ["Measure the walnuts and raisins into a small bowl."],
    },
    {
      id: "gb-orange-yogurt",
      name: "Orange juice and plain yogurt",
      slots: ["snack"],
      tier: "premium",
      kcal: 188, p: 20, f: 4, c: 18, cost: 1.55,
      vegetarian: true,
      allergens: ["dairy"],
      maxServings: 1.5,
      ing: [
        ["Unsweetened orange juice", 100, "produce"],
        ["Plain Greek yogurt", 190, "dairy"],
      ],
      method: ["Serve the measured unsweetened orange juice with plain yogurt."],
    },
  ],
);
