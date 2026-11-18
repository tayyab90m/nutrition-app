/**
 * A small seed food table for text logging, stored per 100 g as AGENTS.md
 * requires. Replaced by the USDA + Open Food Facts import in phase 0 step 4;
 * the shape deliberately matches `food_nutrients` so the swap is a data change.
 */
export interface FoodPortion {
  label: string;
  grams: number;
}

export interface Food {
  id: string;
  name: string;
  /** Alternative names and local spellings, used by search. */
  aliases: string[];
  per100g: { kcal: number; proteinG: number; fatG: number; carbsG: number };
  portions: FoodPortion[];
  /** Where the numbers came from, so the UI can show provenance. */
  source: "usda" | "off" | "national" | "seed";
}

const food = (
  id: string,
  name: string,
  kcal: number,
  proteinG: number,
  fatG: number,
  carbsG: number,
  portions: FoodPortion[],
  aliases: string[] = [],
  source: Food["source"] = "seed",
): Food => ({
  id,
  name,
  aliases,
  per100g: { kcal, proteinG, fatG, carbsG },
  portions,
  source,
});

export const SEED_FOODS: Food[] = [
  // Staples
  food("rice-cooked", "Rice, cooked", 130, 2.7, 0.3, 28, [
    { label: "cup", grams: 160 },
    { label: "plate", grams: 250 },
  ], ["chawal", "boiled rice"]),
  food("roti", "Roti / chapati", 297, 11, 7.5, 48, [{ label: "roti", grams: 55 }], ["chapati", "phulka"]),
  food("naan", "Naan", 310, 9, 6, 53, [{ label: "naan", grams: 90 }]),
  food("bread-wholemeal", "Wholemeal bread", 247, 13, 3.4, 41, [
    { label: "slice", grams: 36 },
  ], ["brown bread"]),
  food("pasta-cooked", "Pasta, cooked", 158, 5.8, 0.9, 31, [
    { label: "bowl", grams: 220 },
  ]),
  food("oats-dry", "Oats, dry", 379, 13, 6.5, 68, [
    { label: "serving", grams: 40 },
    { label: "cup", grams: 80 },
  ], ["porridge oats", "rolled oats"]),
  food("potato-boiled", "Potato, boiled", 87, 1.9, 0.1, 20, [
    { label: "medium", grams: 170 },
  ], ["aloo"]),
  food("sweet-potato", "Sweet potato, baked", 90, 2, 0.1, 21, [
    { label: "medium", grams: 150 },
  ]),

  // Protein
  food("chicken-breast", "Chicken breast, cooked", 165, 31, 3.6, 0, [
    { label: "fillet", grams: 170 },
    { label: "piece", grams: 120 },
  ], ["murgh", "chicken"]),
  food("chicken-thigh", "Chicken thigh, cooked", 209, 26, 11, 0, [
    { label: "thigh", grams: 110 },
  ]),
  food("beef-mince", "Beef mince, cooked", 250, 26, 15, 0, [
    { label: "serving", grams: 150 },
  ], ["keema", "minced beef"]),
  food("mutton", "Mutton, cooked", 258, 25, 17, 0, [{ label: "serving", grams: 150 }], ["lamb", "goat"]),
  food("egg", "Egg, whole", 155, 13, 11, 1.1, [
    { label: "egg", grams: 50 },
    { label: "large egg", grams: 58 },
  ], ["anda"]),
  food("salmon", "Salmon, cooked", 208, 22, 13, 0, [{ label: "fillet", grams: 150 }]),
  food("tuna-tinned", "Tuna, tinned in water", 116, 26, 1, 0, [
    { label: "tin", grams: 110 },
  ]),
  food("cod", "Cod, cooked", 105, 23, 0.9, 0, [{ label: "fillet", grams: 180 }], ["white fish", "haddock"]),
  food("lentils-cooked", "Lentils, cooked", 116, 9, 0.4, 20, [
    { label: "bowl", grams: 200 },
  ], ["daal", "dal", "masoor"]),
  food("chickpeas-cooked", "Chickpeas, cooked", 164, 8.9, 2.6, 27, [
    { label: "bowl", grams: 180 },
  ], ["chana", "garbanzo"]),
  food("kidney-beans", "Kidney beans, cooked", 127, 8.7, 0.5, 23, [
    { label: "serving", grams: 150 },
  ], ["rajma"]),
  food("baked-beans", "Baked beans", 94, 4.8, 0.5, 15, [
    { label: "half tin", grams: 200 },
  ]),
  food("tofu", "Tofu, firm", 144, 15, 8.7, 3.9, [{ label: "block", grams: 150 }]),
  food("whey-protein", "Whey protein powder", 380, 78, 5, 8, [
    { label: "scoop", grams: 30 },
  ], ["protein powder"]),

  // Dairy
  food("milk-whole", "Milk, whole", 61, 3.2, 3.3, 4.8, [
    { label: "glass", grams: 250 },
    { label: "cup", grams: 240 },
  ], ["doodh"]),
  food("yogurt-plain", "Yogurt, plain", 59, 10, 0.4, 3.6, [
    { label: "pot", grams: 170 },
    { label: "bowl", grams: 250 },
  ], ["dahi", "curd"]),
  food("greek-yogurt", "Greek yogurt", 97, 9, 5, 3.6, [{ label: "pot", grams: 170 }], ["skyr"]),
  food("cheddar", "Cheddar cheese", 403, 25, 33, 1.3, [
    { label: "slice", grams: 25 },
  ], ["cheese"]),
  food("cottage-cheese", "Cottage cheese", 98, 11, 4.3, 3.4, [
    { label: "pot", grams: 250 },
  ], ["paneer-style"]),
  food("paneer", "Paneer", 265, 18, 20, 3.6, [{ label: "serving", grams: 100 }]),

  // Fruit and vegetables
  food("banana", "Banana", 89, 1.1, 0.3, 23, [{ label: "medium", grams: 120 }], ["kela"]),
  food("apple", "Apple", 52, 0.3, 0.2, 14, [{ label: "medium", grams: 180 }], ["seb"]),
  food("orange", "Orange", 47, 0.9, 0.1, 12, [{ label: "medium", grams: 130 }], ["kinnow"]),
  food("mango", "Mango", 60, 0.8, 0.4, 15, [{ label: "medium", grams: 200 }], ["aam"]),
  food("dates", "Dates", 282, 2.5, 0.4, 75, [{ label: "date", grams: 8 }], ["khajoor"]),
  food("spinach", "Spinach, cooked", 23, 3, 0.4, 3.8, [{ label: "serving", grams: 150 }], ["palak", "saag"]),
  food("broccoli", "Broccoli, cooked", 35, 2.4, 0.4, 7, [{ label: "serving", grams: 150 }]),
  food("mixed-veg", "Mixed vegetables, cooked", 45, 2.3, 0.3, 8.7, [
    { label: "serving", grams: 150 },
  ], ["sabzi"]),
  food("tomato", "Tomato", 18, 0.9, 0.2, 3.9, [{ label: "medium", grams: 120 }], ["tamatar"]),
  food("avocado", "Avocado", 160, 2, 15, 8.5, [{ label: "half", grams: 70 }]),

  // Fats, nuts, extras
  food("peanut-butter", "Peanut butter", 588, 25, 50, 20, [
    { label: "tablespoon", grams: 16 },
  ]),
  food("almonds", "Almonds", 579, 21, 50, 22, [{ label: "handful", grams: 30 }], ["badam"]),
  food("mixed-nuts", "Mixed nuts", 607, 20, 54, 21, [{ label: "handful", grams: 30 }]),
  food("olive-oil", "Olive oil", 884, 0, 100, 0, [{ label: "tablespoon", grams: 14 }]),
  food("cooking-oil", "Cooking oil", 884, 0, 100, 0, [{ label: "tablespoon", grams: 14 }], ["ghee", "sunflower oil"]),
  food("butter", "Butter", 717, 0.9, 81, 0.1, [{ label: "pat", grams: 10 }], ["makhan"]),
  food("sugar", "Sugar", 387, 0, 0, 100, [{ label: "teaspoon", grams: 4 }], ["cheeni"]),
  food("honey", "Honey", 304, 0.3, 0, 82, [{ label: "tablespoon", grams: 21 }], ["shahad"]),
  food("dark-chocolate", "Dark chocolate", 598, 7.8, 43, 46, [
    { label: "square", grams: 10 },
  ]),
  food("crisps", "Crisps", 536, 7, 34, 53, [{ label: "small bag", grams: 25 }], ["chips"]),
  food("biscuits", "Biscuits, sweet", 480, 6, 20, 68, [{ label: "biscuit", grams: 12 }]),
  food("samosa", "Samosa", 308, 5, 18, 32, [{ label: "samosa", grams: 60 }]),
  food("tea-with-milk", "Tea with milk and sugar", 48, 1.3, 1.3, 7.8, [
    { label: "cup", grams: 200 },
  ], ["chai", "doodh patti"]),
  food("cola", "Cola", 42, 0, 0, 10.6, [
    { label: "can", grams: 330 },
    { label: "bottle", grams: 500 },
  ], ["soft drink", "fizzy drink"]),
];

/** Simple name + alias search, good enough until pg_trgm lands. */
export function searchFoods(query: string, limit = 12): Food[] {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return [];
  const scored: { food: Food; score: number }[] = [];
  for (const item of SEED_FOODS) {
    const haystack = [item.name, ...item.aliases].map((s) => s.toLowerCase());
    let score = 0;
    for (const name of haystack) {
      if (name === q) score = Math.max(score, 100);
      else if (name.startsWith(q)) score = Math.max(score, 80);
      else if (name.includes(q)) score = Math.max(score, 60);
    }
    if (score > 0) scored.push({ food: item, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name))
    .slice(0, limit)
    .map((s) => s.food);
}

export function foodById(id: string): Food | undefined {
  return SEED_FOODS.find((f) => f.id === id);
}

/** Nutrition for an arbitrary gram amount of a food. */
export function nutritionFor(
  item: Food,
  grams: number,
): { kcal: number; proteinG: number; fatG: number; carbsG: number } {
  const factor = grams / 100;
  return {
    kcal: Math.round(item.per100g.kcal * factor),
    proteinG: Math.round(item.per100g.proteinG * factor * 10) / 10,
    fatG: Math.round(item.per100g.fatG * factor * 10) / 10,
    carbsG: Math.round(item.per100g.carbsG * factor * 10) / 10,
  };
}
