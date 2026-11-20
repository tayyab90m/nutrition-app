import {
  matchesDietary,
  tierAllows,
  tierRank,
  type Aisle,
  type Recipe,
} from "./recipes";
import type { DietaryRules, MealSlot, Targets, Tier } from "./types";

/** How a day's calories are divided between meals. Each config sums to 1. */
export type SlotShares = Partial<Record<MealSlot, number>>;

/** Four eating times: three meals and a snack. The engine's default. */
export const SLOT_SHARE: Record<MealSlot, number> = {
  breakfast: 0.25,
  lunch: 0.325,
  dinner: 0.325,
  snack: 0.1,
};

/**
 * Three meals and nothing else — breakfast, lunch, dinner.
 *
 * Lunch and dinner carry more than breakfast because that is how people
 * actually eat, and because the protein-dense dishes tend to sit there.
 */
export const THREE_MEAL_SHARE: SlotShares = {
  breakfast: 0.3,
  lunch: 0.35,
  dinner: 0.35,
};

const SLOT_ORDER: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

function sharesOf(options: SolveOptions): SlotShares {
  return options.slots ?? SLOT_SHARE;
}

/** Dishes to skip in this slot, as a set for the candidate filter. */
function avoidFor(
  options: Pick<SolveOptions, "avoidBySlot">,
  slot: MealSlot,
): ReadonlySet<string> {
  return new Set(options.avoidBySlot?.[slot] ?? []);
}

/** The slots this day uses, in eating order. */
function slotsOf(options: SolveOptions): MealSlot[] {
  const shares = sharesOf(options);
  return SLOT_ORDER.filter((slot) => (shares[slot] ?? 0) > 0);
}

function slotKcalOf(options: SolveOptions, slot: MealSlot): number {
  return options.targets.kcal * (sharesOf(options)[slot] ?? 0);
}

/** Acceptance window from AGENTS.md: kcal ±5%, protein ±10 g. */
export const KCAL_TOLERANCE = 0.05;
export const PROTEIN_TOLERANCE_G = 10;

/**
 * Target cost per tier, as a share of the user's stated daily food spend
 * (AGENTS.md). Economic and medium are ceilings to stay under; premium is a
 * floor the tier is expected to pass — it is the "if money were easier" plan,
 * so it is not capped by what the user said they can spend.
 */
export const TIER_BUDGET_SHARE: Record<Tier, number> = {
  economic: 0.7,
  medium: 1.0,
  premium: 1.5,
};

const TIER_BUDGET_IS_CEILING: Record<Tier, boolean> = {
  economic: true,
  medium: true,
  premium: false,
};

export interface PlannedMeal {
  slot: MealSlot;
  recipe: Recipe;
  /** Portions of the recipe, in 0.25 steps. */
  servings: number;
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  cost: number;
}

export interface ShoppingItem {
  name: string;
  grams: number;
  aisle: Aisle;
}

export interface DayPlan {
  /** Undefined when the day was solved without a price tier. */
  tier?: Tier;
  region: string;
  currency: string;
  meals: PlannedMeal[];
  totals: { kcal: number; proteinG: number; fatG: number; carbsG: number };
  dailyCost: number;
  /** Cost as a share of the user's stated daily spend, when one was given. */
  costShareOfBudget?: number;
  withinKcalTolerance: boolean;
  withinProteinTolerance: boolean;
  /**
   * True when the day costs no more than this tier's share of the stated
   * budget (70% for economic, 100% medium, 150% premium) — the aim, not a
   * promise. Undefined when no budget was given.
   */
  withinTierBudget?: boolean;
  /**
   * True when the day costs no more than the user actually said they can
   * spend. This is the one that matters: false means the cheapest honest plan
   * at these calories still costs more than their budget, and the UI says so
   * rather than quietly cutting their food.
   */
  withinStatedBudget?: boolean;
  /** This tier's spending allowance, in the region's currency. */
  budgetAllowance?: number;
  shoppingList: ShoppingItem[];
}

export interface SolveOptions {
  pool: Recipe[];
  targets: Pick<Targets, "kcal" | "proteinG">;
  /**
   * Restrict the day to a price tier. Leave it out to recommend from every
   * dish the user can eat, judged on nutrition alone — which is what the app
   * does now that meals are chosen for the body rather than for a budget.
   */
  tier?: Tier;
  region: string;
  dietary?: DietaryRules;
  /** Which meals make up the day. Defaults to `SLOT_SHARE` (with a snack). */
  slots?: SlotShares;
  /** Logged portions are included in totals and kept unchanged. */
  fixedMeals?: Partial<Record<MealSlot, PlannedMeal>>;
  /**
   * Dishes already served in a slot recently, newest last. They are skipped
   * so a swap keeps finding something new — until the slot runs out of
   * dishes, at which point the rotation starts over rather than refusing.
   *
   * The engine stays stateless: the caller remembers what it has shown.
   */
  avoidBySlot?: Partial<Record<MealSlot, readonly string[]>>;
  /** Stated daily food spend in the region's currency. Needs `tier`. */
  dailyBudget?: number;
  /** Any string; the same seed always produces the same plan. */
  seed?: string;
}

export class NoFeasiblePlanError extends Error {
  constructor(
    public readonly slot: MealSlot,
    public readonly tier?: Tier,
  ) {
    super(
      tier
        ? `No ${tier} recipe available for ${slot} under these rules`
        : `No recipe available for ${slot} under these rules`,
    );
    this.name = "NoFeasiblePlanError";
  }
}

/**
 * Greedy slot fill, then a swap-and-scale pass to land inside the kcal and
 * protein windows. Deterministic for a given seed.
 */
export function solveDayPlan(options: SolveOptions): DayPlan {
  const { targets, tier, region, dietary, seed } = options;
  const eligible = options.pool.filter(
    (r) =>
      r.region === region &&
      (tier === undefined || tierAllows(tier, r.tier)) &&
      matchesDietary(r, dietary),
  );

  const rand = mulberry32(hash(`${seed ?? "default"}|${tier ?? "any"}|${region}`));
  const targetDensity = targets.proteinG / targets.kcal;
  const allowance = budgetAllowance(options);
  const shares = sharesOf(options);
  const used = new Set(Object.values(options.fixedMeals ?? {}).map((meal) => meal.recipe.id));
  const meals: PlannedMeal[] = [];

  for (const slot of slotsOf(options)) {
    const fixed = options.fixedMeals?.[slot];
    if (fixed) {
      meals.push(fixed);
      continue;
    }
    const slotKcal = slotKcalOf(options, slot);
    const unused = (pool: Recipe[]) => pool.filter((r) => !used.has(r.id));

    // Prefer the tier's own mains, but fall back to anything allowed once they
    // are used up. Without the fallback, adding a dish to a tier could make a
    // plan impossible — a lunch and dinner dish taken at lunch left dinner with
    // nothing, and the solver threw rather than reaching for a cheaper tier.
    let candidates = unused(candidatesFor(slot, eligible, tier, avoidFor(options, slot)));
    if (candidates.length === 0) {
      candidates = unused(eligible.filter((r) => r.slots.includes(slot)));
    }
    if (candidates.length === 0) throw new NoFeasiblePlanError(slot, tier);

    const picked = bestCandidate(candidates, {
      tier,
      targetDensity,
      jitter: rand(),
      slotCostAllowance:
        allowance === undefined
          ? undefined
          : allowance * (shares[slot] ?? 0),
    });
    used.add(picked.id);
    meals.push(portion(picked, slot, slotKcal));
  }

  let plan = closeKcalGap(assemble(meals, options), options);

  // Protein and calories pull against each other: swapping a dish for a denser
  // one changes both. Alternate the two passes until the day settles.
  for (let round = 0; round < 3; round += 1) {
    if (plan.withinProteinTolerance) break;
    const improved = improveProteinFit(plan, options, eligible);
    if (!improved) break;
    plan = improved;
  }

  // Then spend as little as the pool allows without giving up the numbers.
  // Economic always trims, so it is reliably the cheapest of the three tiers;
  // the others only trim when they are over their ceiling.
  for (let round = 0; round < 4; round += 1) {
    const mustTrim = tier === "economic" || plan.withinTierBudget === false;
    if (!mustTrim) break;
    const cheaper = reduceCost(plan, options, eligible);
    if (!cheaper) break;
    plan = cheaper;
  }

  return plan;
}

/**
 * Which dishes may fill a slot in this tier.
 *
 * The three tiers have to be three real choices — "same kcal and macros,
 * different ingredients and cost" (AGENTS.md). Left purely to scoring, a
 * low-protein target makes the cheapest dishes win in every tier and medium
 * comes out identical to economic. So the main meals come from the tier's own
 * dishes when it has any; breakfast and snacks may come from any tier at or
 * below it, which keeps variety wide and cost sane.
 */
function candidatesFor(
  slot: MealSlot,
  eligible: Recipe[],
  tier: Tier | undefined,
  avoid: ReadonlySet<string> = new Set(),
): Recipe[] {
  const inSlot = eligible.filter((r) => r.slots.includes(slot));
  const tiered = pickTier(slot, inSlot, tier);
  if (avoid.size === 0) return tiered;

  const fresh = tiered.filter((r) => !avoid.has(r.id));
  // Every dish this slot has is in the recent list: start the rotation over.
  // Repeating the oldest dish beats refusing to swap at all.
  return fresh.length > 0 ? fresh : tiered;
}

function pickTier(
  slot: MealSlot,
  inSlot: Recipe[],
  tier: Tier | undefined,
): Recipe[] {
  // No tier: every dish the user can eat competes on nutrition alone.
  if (tier === undefined || tier === "economic") return inSlot;
  if (slot !== "lunch" && slot !== "dinner") return inSlot;
  const ownTier = inSlot.filter((r) => r.tier === tier);
  // Dietary rules can empty a tier's own mains; then anything allowed will do.
  return ownTier.length > 0 ? ownTier : inSlot;
}

/**
 * What this tier may spend per day, if the user stated a budget. Undefined for
 * premium, which has no ceiling.
 */
function budgetAllowance(options: SolveOptions): number | undefined {
  if (!options.dailyBudget || options.dailyBudget <= 0) return undefined;
  // A budget only means something against a tier's share of it.
  if (options.tier === undefined) return undefined;
  if (!TIER_BUDGET_IS_CEILING[options.tier]) return undefined;
  return options.dailyBudget * TIER_BUDGET_SHARE[options.tier];
}

/** All three tiers for the same targets, so the UI can show them side by side. */
export function solveAllTiers(
  options: Omit<SolveOptions, "tier">,
): Record<Tier, DayPlan> {
  return {
    economic: solveDayPlan({ ...options, tier: "economic" }),
    medium: solveDayPlan({ ...options, tier: "medium" }),
    premium: solveDayPlan({ ...options, tier: "premium" }),
  };
}

/**
 * Replace one slot's dish with the next best alternative, keeping the rest of
 * the day intact and re-closing the calorie gap.
 */
export function swapMeal(
  plan: DayPlan,
  slot: MealSlot,
  options: Omit<SolveOptions, "tier">,
): DayPlan {
  if (options.fixedMeals?.[slot]) return plan;
  const current = plan.meals.find((m) => m.slot === slot);
  if (!current) return plan;

  const usedElsewhere = new Set(
    plan.meals.filter((m) => m.slot !== slot).map((m) => m.recipe.id),
  );
  const eligible = options.pool.filter(
    (r) =>
      r.region === options.region &&
      (plan.tier === undefined || tierAllows(plan.tier, r.tier)) &&
      matchesDietary(r, options.dietary),
  );
  const available = (pool: Recipe[]) =>
    pool.filter((r) => r.id !== current.recipe.id && !usedElsewhere.has(r.id));

  // A swap is the user saying "not this one". If the tier's own dishes for the
  // slot are used up, a dish from a cheaper tier beats refusing to change it.
  let candidates = available(
    candidatesFor(slot, eligible, plan.tier, avoidFor(options, slot)),
  );
  if (candidates.length === 0) {
    candidates = available(eligible.filter((r) => r.slots.includes(slot)));
  }
  if (candidates.length === 0) return plan;

  const merged: SolveOptions = { ...options, tier: plan.tier };
  const targetDensity = options.targets.proteinG / options.targets.kcal;
  const rand = mulberry32(hash(`${current.recipe.id}|swap|${slot}`));
  const allowance = budgetAllowance(merged);
  const share = sharesOf(merged)[slot] ?? 0;
  const next = bestCandidate(candidates, {
    tier: plan.tier,
    targetDensity,
    jitter: rand(),
    slotCostAllowance: allowance === undefined ? undefined : allowance * share,
  });

  const meals = plan.meals.map((m) =>
    m.slot === slot ? portion(next, slot, slotKcalOf(merged, slot)) : m,
  );

  return closeKcalGap(assemble(meals, merged), merged);
}

interface ScoringContext {
  tier: Tier | undefined;
  targetDensity: number;
  jitter: number;
  /** Share of the tier's daily allowance this slot may use, when known. */
  slotCostAllowance?: number;
}

function bestCandidate(
  candidates: Recipe[],
  context: ScoringContext,
): Recipe {
  let best: Recipe | undefined;
  let bestScore = -Infinity;
  for (const [index, recipe] of candidates.entries()) {
    const score = scoreRecipe(recipe, context, index);
    if (score > bestScore) {
      bestScore = score;
      best = recipe;
    }
  }
  // `candidates` is non-empty at every call site.
  return best ?? (candidates[0] as Recipe);
}

function scoreRecipe(
  recipe: Recipe,
  context: ScoringContext,
  index: number,
): number {
  const density = recipe.perServing.proteinG / Math.max(1, recipe.perServing.kcal);
  // 1 when the dish matches the day's protein density, falling off from there.
  const densityFit = 1 - Math.min(1, Math.abs(density - context.targetDensity) / 0.08);
  const variety = ((context.jitter * 97 + index * 31) % 100) / 100;

  // Without a tier there is no price story to tell: judge the dish on how well
  // it fits the day's protein density, and let variety break the ties.
  if (context.tier === undefined) {
    return densityFit * 0.8 + variety * 0.2;
  }

  const tierAffinity = recipe.tier === context.tier ? 1 : 0.45;
  const tierSpread = tierRank(recipe.tier) / 2;
  // Premium should feel premium; economic should stay cheap.
  const tierCostFit =
    context.tier === "economic"
      ? 1 - tierSpread
      : context.tier === "premium"
        ? tierSpread
        : 1 - Math.abs(tierSpread - 0.5);

  // The budget is a ceiling, not a race to the bottom: without this penalty a
  // cheap dish would win every tier and premium would stop being premium.
  const penalty = overAllowancePenalty(recipe, context.slotCostAllowance);

  return (
    densityFit * 0.4 +
    // Weighted high enough that a premium day actually serves premium food:
    // protein is fixed up afterwards by `improveProteinFit`, but a tier that
    // looks like every other tier cannot be fixed up at all.
    tierAffinity * 0.35 +
    tierCostFit * 0.15 +
    variety * 0.1 -
    penalty * 0.5
  );
}

/** 0 while a serving fits the slot's allowance, rising to 1 as it doubles it. */
function overAllowancePenalty(
  recipe: Recipe,
  slotCostAllowance: number | undefined,
): number {
  if (slotCostAllowance === undefined || slotCostAllowance <= 0) return 0;
  const ratio = recipe.costPerServing / slotCostAllowance;
  if (ratio <= 1) return 0;
  return Math.min(1, ratio - 1);
}

function portion(recipe: Recipe, slot: MealSlot, slotKcal: number): PlannedMeal {
  const raw = slotKcal / Math.max(1, recipe.perServing.kcal);
  const servings = clampServings(recipe, raw);
  return mealFrom(recipe, slot, servings);
}

function mealFrom(
  recipe: Recipe,
  slot: MealSlot,
  servings: number,
): PlannedMeal {
  return {
    slot,
    recipe,
    servings,
    kcal: Math.round(recipe.perServing.kcal * servings),
    proteinG: Math.round(recipe.perServing.proteinG * servings),
    fatG: Math.round(recipe.perServing.fatG * servings),
    carbsG: Math.round(recipe.perServing.carbsG * servings),
    cost: round2(recipe.costPerServing * servings),
  };
}

function clampServings(recipe: Recipe, servings: number): number {
  const stepped = Math.round(servings * 4) / 4;
  return Math.min(recipe.maxServings, Math.max(recipe.minServings, stepped));
}

function assemble(meals: PlannedMeal[], options: SolveOptions): DayPlan {
  const totals = meals.reduce(
    (acc, m) => ({
      kcal: acc.kcal + m.kcal,
      proteinG: acc.proteinG + m.proteinG,
      fatG: acc.fatG + m.fatG,
      carbsG: acc.carbsG + m.carbsG,
    }),
    { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 },
  );
  const currency = meals.find((m) => m.recipe.region === options.region)?.recipe.currency
    ?? options.pool.find((recipe) => recipe.region === options.region)?.currency
    ?? meals[0]?.recipe.currency ?? "USD";
  const dailyCost = round2(meals.reduce((sum, m) => sum + (m.recipe.currency === currency ? m.cost : 0), 0));

  const plan: DayPlan = {
    tier: options.tier,
    region: options.region,
    currency,
    meals: [...meals].sort(
      (a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot),
    ),
    totals,
    dailyCost,
    withinKcalTolerance:
      Math.abs(totals.kcal - options.targets.kcal) <=
      options.targets.kcal * KCAL_TOLERANCE,
    withinProteinTolerance:
      Math.abs(totals.proteinG - options.targets.proteinG) <=
      PROTEIN_TOLERANCE_G,
    shoppingList: buildShoppingList(meals),
  };

  if (options.dailyBudget && options.dailyBudget > 0) {
    plan.costShareOfBudget =
      Math.round((dailyCost / options.dailyBudget) * 1000) / 1000;
    plan.withinStatedBudget = dailyCost <= options.dailyBudget;
    const allowance = budgetAllowance(options);
    if (allowance !== undefined) {
      plan.budgetAllowance = round2(allowance);
      plan.withinTierBudget = dailyCost <= allowance;
    }
  }
  return plan;
}

/**
 * Trade the most expensive dish for a cheaper one, as long as the day still
 * hits its calories and does not lose protein it already had.
 */
function reduceCost(
  plan: DayPlan,
  options: SolveOptions,
  eligible: Recipe[],
): DayPlan | undefined {
  const inPlan = new Set(plan.meals.map((m) => m.recipe.id));
  let best = plan;

  for (const meal of plan.meals) {
    if (options.fixedMeals?.[meal.slot]) continue;
    const slotKcal = slotKcalOf(options, meal.slot);
    for (const candidate of candidatesFor(
      meal.slot,
      eligible,
      options.tier,
      avoidFor(options, meal.slot),
    )) {
      if (inPlan.has(candidate.id)) continue;
      // Compared on the assembled day, not per serving: a dish that is cheap
      // per portion but needs three of them is not actually cheaper.

      const meals = plan.meals.map((m) =>
        m.slot === meal.slot ? portion(candidate, meal.slot, slotKcal) : m,
      );
      const trial = closeKcalGap(assemble(meals, options), options);

      if (!trial.withinKcalTolerance) continue;
      if (plan.withinProteinTolerance && !trial.withinProteinTolerance) continue;
      // Saving money must never cost protein the day already had. Without this
      // the economic tier quietly becomes the cheapest pile of carbohydrate
      // whenever the protein target is out of reach for the pool.
      if (trial.totals.proteinG < plan.totals.proteinG) continue;
      if (trial.dailyCost < best.dailyCost) best = trial;
    }
  }

  return best === plan ? undefined : best;
}

/**
 * Try every single-dish replacement and keep the one that lands protein closest
 * to target, calories still inside their window. Returns undefined when no
 * swap is an improvement — the pool simply cannot hit the number.
 */
function improveProteinFit(
  plan: DayPlan,
  options: SolveOptions,
  eligible: Recipe[],
): DayPlan | undefined {
  const inPlan = new Set(plan.meals.map((m) => m.recipe.id));
  let best = plan;
  let bestGap = proteinGap(plan, options);

  for (const meal of plan.meals) {
    if (options.fixedMeals?.[meal.slot]) continue;
    const slotKcal = slotKcalOf(options, meal.slot);
    for (const candidate of candidatesFor(
      meal.slot,
      eligible,
      options.tier,
      avoidFor(options, meal.slot),
    )) {
      if (inPlan.has(candidate.id)) continue;

      const meals = plan.meals.map((m) =>
        m.slot === meal.slot ? portion(candidate, meal.slot, slotKcal) : m,
      );
      const trial = closeKcalGap(assemble(meals, options), options);
      if (!trial.withinKcalTolerance && plan.withinKcalTolerance) continue;

      const gap = proteinGap(trial, options);
      if (gap < bestGap - 0.5) {
        best = trial;
        bestGap = gap;
      }
    }
  }

  return best === plan ? undefined : best;
}

function proteinGap(plan: DayPlan, options: SolveOptions): number {
  return Math.abs(plan.totals.proteinG - options.targets.proteinG);
}

/** Nudge servings in 0.25 steps until total calories land inside ±5%. */
function closeKcalGap(plan: DayPlan, options: SolveOptions): DayPlan {
  let meals = [...plan.meals];

  for (let step = 0; step < 24; step += 1) {
    const totalKcal = meals.reduce((sum, m) => sum + m.kcal, 0);
    const gap = options.targets.kcal - totalKcal;
    if (Math.abs(gap) <= options.targets.kcal * KCAL_TOLERANCE) break;

    const direction = gap > 0 ? 1 : -1;
    const adjustable = meals
      .map((m, index) => ({ m, index }))
      // Snack flexes first, then the largest meals.
      .sort((a, b) => slotFlexibility(b.m.slot) - slotFlexibility(a.m.slot))
      .find(({ m }) => !options.fixedMeals?.[m.slot] && canStep(m, direction));
    if (!adjustable) break;

    const target = meals[adjustable.index];
    if (!target) break;
    meals = meals.map((m, index) =>
      index === adjustable.index
        ? mealFrom(target.recipe, target.slot, target.servings + 0.25 * direction)
        : m,
    );
  }

  return assemble(meals, options);
}

function canStep(meal: PlannedMeal, direction: number): boolean {
  const next = meal.servings + 0.25 * direction;
  return next >= meal.recipe.minServings && next <= meal.recipe.maxServings;
}

function slotFlexibility(slot: MealSlot): number {
  return slot === "snack" ? 3 : slot === "breakfast" ? 2 : 1;
}

export function buildShoppingList(meals: PlannedMeal[]): ShoppingItem[] {
  const byName = new Map<string, ShoppingItem>();
  for (const meal of meals) {
    for (const ingredient of meal.recipe.ingredients) {
      const key = `${ingredient.aisle}|${ingredient.name.toLowerCase()}`;
      const existing = byName.get(key);
      const grams = Math.round(ingredient.grams * meal.servings);
      if (existing) {
        existing.grams += grams;
      } else {
        byName.set(key, {
          name: ingredient.name,
          grams,
          aisle: ingredient.aisle,
        });
      }
    }
  }
  const aisleOrder: Aisle[] = [
    "produce",
    "protein",
    "dairy",
    "grains",
    "pantry",
    "spices",
    "frozen",
  ];
  return [...byName.values()].sort(
    (a, b) =>
      aisleOrder.indexOf(a.aisle) - aisleOrder.indexOf(b.aisle) ||
      a.name.localeCompare(b.name),
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
