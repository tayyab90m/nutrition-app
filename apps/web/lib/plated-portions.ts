import { recipeServingGrams } from "@nutrifree/data";
import { formatIngredientAmount, type Ingredient, type PlannedMeal } from "@nutrifree/engine";

type PlateItem = readonly [amount: number, unit: string, food?: string, pluralUnit?: string];

// These are kitchen measures for one recipe serving. The ingredient weights
// still determine the recipe quantities, cost and nutrition.
const PLATED_PORTIONS: Record<string, readonly PlateItem[]> = {
  "pk-dates-orange": [[25, "g", "pitted dates"], [150, "g", "orange"]],
  "pk-badam-khubani": [[22, "g", "unsalted almonds"], [25, "g", "dried apricots"]],
  "pk-kinnow-yogurt": [[100, "mL", "unsweetened kinnow juice"], [190, "g", "plain yogurt"]],
  "gb-apple-almonds": [[150, "g", "apple"], [22, "g", "unsalted almonds"]],
  "gb-walnut-raisin": [[20, "g", "unsalted walnuts"], [25, "g", "raisins"]],
  "gb-orange-yogurt": [[100, "mL", "unsweetened orange juice"], [190, "g", "plain yogurt"]],
  "sa-dates-orange": [[25, "g", "pitted dates"], [140, "g", "orange"]],
  "sa-date-almonds": [[25, "g", "pitted dates"], [22, "g", "unsalted almonds"]],
  "sa-laban-dates": [[200, "g", "plain yogurt"], [28, "g", "pitted dates"]],
  "sa-orange-yogurt": [[100, "mL", "unsweetened orange juice"], [175, "g", "plain yogurt"]],
  "jp-edamame-snack": [[150, "g", "steamed edamame"]],
  "jp-walnut-apricot": [[20, "g", "unsalted walnuts"], [25, "g", "dried apricots"]],
  "jp-mandarin-yogurt": [[100, "mL", "unsweetened mandarin juice"], [185, "g", "plain yogurt"]],
  "jp-mandarin-apple": [[130, "g", "mandarin"], [120, "g", "apple"]],
  "jp-apple-soy": [[120, "g", "apple"], [110, "g", "steamed edamame"]],
  "pk-daal-chawal": [[1, "bowl", "daal"], [1, "bowl", "cooked rice"]],
  "pk-anda-paratha": [[1, "egg paratha"]],
  "pk-chana-chaat": [[1, "bowl", "chana chaat"]],
  "pk-roti-sabzi": [[1, "plate", "mixed sabzi"], [2, "roti"]],
  "pk-aloo-anda": [[1, "plate", "aloo anda"]],
  "pk-lassi": [[1, "glass", "namkeen lassi", "glasses"]],
  "pk-chikki": [[40, "g", "peanut chikki"], [250, "mL", "milk"]],
  "pk-banana-milk": [[1, "glass", "banana milk", "glasses"]],
  "pk-chicken-karahi": [[1, "plate", "chicken karahi"], [2, "roti"]],
  "pk-oats-banana": [[1, "bowl", "oats with milk and banana"]],
  "pk-chicken-rice-salad": [[1, "portion", "cooked chicken"], [1, "bowl", "cooked rice"], [1, "portion", "salad"]],
  "pk-fish-curry": [[1, "bowl", "fish curry"], [1, "bowl", "cooked rice"]],
  "pk-keema": [[1, "plate", "keema"], [2, "roti"]],
  "pk-paneer-curry": [[1, "plate", "paneer salan"], [2, "roti"]],
  "pk-eggs-fruit": [[3, "boiled egg"], [1, "portion", "fruit"]],
  "pk-chana-yogurt-snack": [[1, "bowl", "spiced chana with yogurt"]],
  "pk-chicken-quinoa-bowl": [[1, "bowl", "chicken quinoa with avocado"]],
  "pk-cheese-omelette-avocado": [[1, "cheese omelette"], [2, "slice", "avocado toast"]],
  "pk-whey-shake": [[1, "glass", "whey shake", "glasses"]],
  "pk-chana-aloo-breakfast": [[1, "bowl", "chana and potato"], [1, "bowl", "cooked rice"]],
  "pk-aloo-palak-rice": [[1, "bowl", "aloo palak"], [1, "bowl", "cooked rice"]],
  "pk-daal-sabzi": [[1, "bowl", "masoor daal with vegetables"], [1, "bowl", "cooked rice"]],
  "gb-porridge-banana": [[1, "bowl", "porridge with banana"]],
  "gb-oat-pb-porridge": [[1, "bowl", "oat milk porridge with peanut butter"]],
  "gb-beans-toast": [[300, "g", "baked beans"], [3, "slice", "toast"]],
  "gb-lentil-soup": [[1, "bowl", "lentil soup"], [3, "slice", "bread"]],
  "gb-chickpea-curry": [[1, "bowl", "chickpea curry"], [1, "bowl", "cooked rice"]],
  "gb-bacon-sandwich": [[1, "bacon sandwich", undefined, "bacon sandwiches"]],
  "gb-pb-toast": [[2, "slice", "toast with peanut butter"]],
  "gb-hummus-carrots": [[1, "portion", "hummus and carrots"], [1, "pitta"]],
  "gb-chicken-rice-veg": [[1, "portion", "cooked chicken and vegetables"], [1, "bowl", "cooked rice"]],
  "gb-turkey-chilli": [[1, "bowl", "turkey chilli"], [1, "bowl", "cooked rice"]],
  "gb-tofu-stir-fry": [[1, "plate", "tofu and black bean stir-fry"], [1, "bowl", "cooked rice"]],
  "gb-eggs-avocado-toast": [[3, "egg"], [3, "slice", "avocado toast"]],
  "gb-protein-porridge": [[1, "bowl", "protein porridge"]],
  "gb-chicken-halloumi-bowl": [[1, "bowl", "chicken and halloumi"]],
  "gb-smoked-salmon-bagel": [[1, "smoked salmon and cream cheese bagel"]],
  "gb-whey-shake": [[1, "glass", "whey shake", "glasses"]],
  "gb-buckwheat-berry-bowl": [[1, "bowl", "buckwheat porridge with berries and seeds"]],
  "gb-lentil-ratatouille": [[1, "bowl", "lentil and vegetable stew"]],
};

// These dishes are served as mixed, with no cooking loss or added water.
const READY_TO_EAT_WEIGHTS: Record<string, string> = {
  "pk-yogurt-bowl": "yogurt with fruit",
  "pk-greek-yogurt-almonds": "Greek yogurt with almonds and berries",
  "gb-yogurt-oats-snack": "yogurt with oats and fruit",
  "gb-greek-yogurt-granola": "Greek yogurt with berries and granola",
  "gb-cottage-cheese-snack": "cottage cheese with fruit",
  "gb-skyr-almonds": "skyr with almonds and raspberries",
};

const FRACTIONS: Record<number, string> = { 0.25: "¼", 0.5: "½", 0.75: "¾" };

function formatAmount(amount: number): string {
  const whole = Math.floor(amount);
  const fraction = FRACTIONS[amount - whole];
  return fraction ? `${whole || ""}${fraction}` : String(amount);
}

function formatVolume(amountMl: number): string {
  const ml = Math.round(amountMl);
  return ml >= 1000 ? `${Number((ml / 1000).toFixed(2))} L` : `${ml} mL`;
}

export function platedPortions({ recipe, servings }: PlannedMeal): string[] {
  const weighedFood = READY_TO_EAT_WEIGHTS[recipe.id];
  if (weighedFood) return [`${Math.round(recipeServingGrams(recipe) * servings)} g of ${weighedFood}`];

  const items: readonly PlateItem[] = PLATED_PORTIONS[recipe.id] ?? [[1, "portion", recipe.name.toLowerCase()]];
  return items.map(([perServing, unit, food, pluralUnit = `${unit}s`]) => {
    const amount = perServing * servings;
    if (unit === "g") return `${Math.round(amount)} g of ${food}`;
    if (unit === "mL") return `${formatVolume(amount)} of ${food}`;

    // People can portion plates and rotis into halves. Use whole counts for eggs and bread.
    const displayAmount = unit.endsWith("egg") || unit === "slice"
      ? Math.max(1, Math.round(amount))
      : amount;
    const approximation = displayAmount === amount ? "" : "About ";
    const label = displayAmount <= 1 ? unit : pluralUnit;
    return `${approximation}${formatAmount(displayAmount)} ${label}${food ? ` of ${food}` : ""}`;
  });
}

export function formatMealIngredient(ingredient: Ingredient, servings: number): string {
  if (/^(milk|oat milk|oat drink|water)$| juice$/i.test(ingredient.name)) {
    return formatVolume(ingredient.grams * servings);
  }
  return formatIngredientAmount(ingredient, servings);
}
