import type { FastifyInstance } from "fastify";
import type { Plan, PlanMeal, Prisma } from "@nutrifree/db";
import { countryOf, poolRegionFor, recipesForCountry } from "@nutrifree/data";
import {
  solveAllTiers,
  solveDayPlan,
  swapMeal,
  type DayPlan,
  type MealSlot,
  type Recipe,
  type Tier,
} from "@nutrifree/engine";
import { NotFoundError } from "../../utils/errors";
import { toEngineProfile } from "../profile/profile.schema";
import { buildTargetsService } from "../targets/targets.service";

type PlanWithMeals = Plan & { meals: PlanMeal[] };

/**
 * The solver lives in `@nutrifree/engine` and the pool in `@nutrifree/data` —
 * the same two packages the client imports. This service only decides which
 * profile and targets to hand them, and writes the answer down.
 */
export function buildPlansService(fastify: FastifyInstance) {
  const { prisma } = fastify;
  const targetsService = buildTargetsService(fastify);

  async function solveInputs(userId: string, seed?: string) {
    const row = await prisma.profile.findUnique({ where: { userId } });
    if (!row) throw new NotFoundError("No profile yet", "no-profile");

    const profile = toEngineProfile(row);
    // Use the stored target when there is one, so a plan matches the numbers
    // the user was actually shown. Otherwise compute without appending.
    const stored = await targetsService.latest(userId);
    const targets = stored
      ? { kcal: stored.kcal, proteinG: stored.proteinG }
      : (await targetsService.compute(userId, { persist: false })).targets;

    const country = countryOf(row.region);
    return {
      targetId: stored?.id ?? null,
      country,
      options: {
        // The same country-to-cuisine mapping the client uses, so a profile
        // planned here and planned offline cannot come out different.
        pool: recipesForCountry(row.region),
        targets: { kcal: targets.kcal, proteinG: targets.proteinG },
        region: poolRegionFor(row.region),
        ...(profile.dietary ? { dietary: profile.dietary } : {}),
        ...(row.dailyBudget !== null ? { dailyBudget: row.dailyBudget } : {}),
        seed: seed ?? userId,
      },
    };
  }

  // The tier is passed in rather than read off the plan: the engine now also
  // solves days with no price tier at all, but this API's plans are always
  // tiered — three real choices is a product rule, not a default.
  function planRowData(
    userId: string,
    targetId: string | null,
    tier: Tier,
    plan: DayPlan,
    seed: string,
    dailyBudget: number | null,
  ): Prisma.PlanUncheckedCreateInput {
    return {
      userId,
      targetId,
      tier,
      region: plan.region,
      currency: plan.currency,
      seed,
      dailyBudget,
      kcal: plan.totals.kcal,
      proteinG: plan.totals.proteinG,
      fatG: plan.totals.fatG,
      carbsG: plan.totals.carbsG,
      dailyCost: plan.dailyCost,
      costShareOfBudget: plan.costShareOfBudget ?? null,
      withinKcalTolerance: plan.withinKcalTolerance,
      withinProteinTolerance: plan.withinProteinTolerance,
      withinTierBudget: plan.withinTierBudget ?? null,
      withinStatedBudget: plan.withinStatedBudget ?? null,
      budgetAllowance: plan.budgetAllowance ?? null,
      shoppingList: plan.shoppingList as unknown as Prisma.InputJsonValue,
    };
  }

  function mealRowData(plan: DayPlan): Prisma.PlanMealCreateWithoutPlanInput[] {
    return plan.meals.map((meal, index) => ({
      slot: meal.slot,
      position: index,
      recipeId: meal.recipe.id,
      recipeName: meal.recipe.name,
      recipe: meal.recipe as unknown as Prisma.InputJsonValue,
      servings: meal.servings,
      kcal: meal.kcal,
      proteinG: meal.proteinG,
      fatG: meal.fatG,
      carbsG: meal.carbsG,
      cost: meal.cost,
    }));
  }

  /** Generate one tier, or all three so the UI can show them side by side. */
  async function generate(
    userId: string,
    input: { tier?: Tier; seed?: string },
  ) {
    const { options, country, targetId } = await solveInputs(userId, input.seed);
    const seed = options.seed;
    const budget = options.dailyBudget ?? null;

    const solved: { tier: Tier; plan: DayPlan }[] = input.tier
      ? [{ tier: input.tier, plan: solveDayPlan({ ...options, tier: input.tier }) }]
      : Object.entries(solveAllTiers(options)).map(([tier, plan]) => ({
          tier: tier as Tier,
          plan,
        }));

    // One transaction: three tiers either all land or none do, so the UI never
    // reads a half-written comparison.
    const stored = await prisma.$transaction(async (tx) =>
      Promise.all(
        solved.map(({ tier, plan }) =>
          tx.plan.create({
            data: {
              ...planRowData(userId, targetId, tier, plan, seed, budget),
              meals: { create: mealRowData(plan) },
            },
            include: { meals: { orderBy: { position: "asc" } } },
          }),
        ),
      ),
    );

    return { plans: stored, country };
  }

  /** Rebuild the engine's `DayPlan` from stored rows, exactly as solved. */
  function toDayPlan(row: PlanWithMeals): DayPlan {
    return {
      tier: row.tier,
      region: row.region,
      currency: row.currency,
      meals: [...row.meals]
        .sort((a, b) => a.position - b.position)
        .map((meal) => ({
          slot: meal.slot,
          recipe: meal.recipe as unknown as Recipe,
          servings: meal.servings,
          kcal: meal.kcal,
          proteinG: meal.proteinG,
          fatG: meal.fatG,
          carbsG: meal.carbsG,
          cost: meal.cost,
        })),
      totals: {
        kcal: row.kcal,
        proteinG: row.proteinG,
        fatG: row.fatG,
        carbsG: row.carbsG,
      },
      dailyCost: row.dailyCost,
      ...(row.costShareOfBudget !== null
        ? { costShareOfBudget: row.costShareOfBudget }
        : {}),
      withinKcalTolerance: row.withinKcalTolerance,
      withinProteinTolerance: row.withinProteinTolerance,
      ...(row.withinTierBudget !== null
        ? { withinTierBudget: row.withinTierBudget }
        : {}),
      ...(row.withinStatedBudget !== null
        ? { withinStatedBudget: row.withinStatedBudget }
        : {}),
      ...(row.budgetAllowance !== null
        ? { budgetAllowance: row.budgetAllowance }
        : {}),
      shoppingList: row.shoppingList as unknown as DayPlan["shoppingList"],
    };
  }

  /** Every read is scoped by userId, so one user's id cannot reach another's plan. */
  async function get(userId: string, planId: string): Promise<PlanWithMeals> {
    const plan = await prisma.plan.findFirst({
      where: { id: planId, userId },
      include: { meals: { orderBy: { position: "asc" } } },
    });
    if (!plan) throw new NotFoundError("Plan not found", "not-found");
    return plan;
  }

  async function list(userId: string, take: number) {
    return prisma.plan.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take,
      include: { meals: { orderBy: { position: "asc" } } },
    });
  }

  /** Swap one slot. The engine picks the replacement and re-closes the gap. */
  async function swap(userId: string, planId: string, slot: MealSlot) {
    const row = await get(userId, planId);
    const { options } = await solveInputs(userId, row.seed);
    const next = swapMeal(toDayPlan(row), slot, options);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.planMeal.deleteMany({ where: { planId } });
      return tx.plan.update({
        where: { id: planId },
        data: {
          kcal: next.totals.kcal,
          proteinG: next.totals.proteinG,
          fatG: next.totals.fatG,
          carbsG: next.totals.carbsG,
          dailyCost: next.dailyCost,
          costShareOfBudget: next.costShareOfBudget ?? null,
          withinKcalTolerance: next.withinKcalTolerance,
          withinProteinTolerance: next.withinProteinTolerance,
          withinTierBudget: next.withinTierBudget ?? null,
          withinStatedBudget: next.withinStatedBudget ?? null,
          budgetAllowance: next.budgetAllowance ?? null,
          shoppingList: next.shoppingList as unknown as Prisma.InputJsonValue,
          meals: { create: mealRowData(next) },
        },
        include: { meals: { orderBy: { position: "asc" } } },
      });
    });

    return updated;
  }

  return { generate, get, list, swap, toDayPlan };
}

export function toPublicPlan(row: PlanWithMeals) {
  return {
    id: row.id,
    tier: row.tier,
    region: row.region,
    currency: row.currency,
    targetId: row.targetId,
    createdAt: row.createdAt.toISOString(),
    totals: {
      kcal: row.kcal,
      proteinG: row.proteinG,
      fatG: row.fatG,
      carbsG: row.carbsG,
    },
    dailyCost: row.dailyCost,
    dailyBudget: row.dailyBudget,
    costShareOfBudget: row.costShareOfBudget,
    budgetAllowance: row.budgetAllowance,
    withinKcalTolerance: row.withinKcalTolerance,
    withinProteinTolerance: row.withinProteinTolerance,
    withinTierBudget: row.withinTierBudget,
    withinStatedBudget: row.withinStatedBudget,
    shoppingList: row.shoppingList,
    meals: [...row.meals]
      .sort((a, b) => a.position - b.position)
      .map((meal) => ({
        slot: meal.slot,
        recipe: meal.recipe,
        servings: meal.servings,
        kcal: meal.kcal,
        proteinG: meal.proteinG,
        fatG: meal.fatG,
        carbsG: meal.carbsG,
        cost: meal.cost,
      })),
  };
}
