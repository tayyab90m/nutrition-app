import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ConflictError, NotFoundError } from "../../utils/errors";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const slot = z.enum(["breakfast", "lunch", "dinner", "snack"]);
const id = z.string().min(1).max(128);
const nutrition = {
  kcal: z.number().nonnegative(),
  proteinG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
};
const ingredient = z.object({
  name: z.string().max(256),
  grams: z.number().positive(),
  aisle: z.enum(["produce", "grains", "protein", "dairy", "pantry", "frozen", "spices"]),
  unit: z.object({ label: z.string().max(128), grams: z.number().positive() }).optional(),
});
const tier = z.enum(["economic", "medium", "premium"]);
const recipe = z.object({
  id, name: z.string().max(256), slots: z.array(slot).max(4), tier,
  region: z.string().length(2), cuisine: z.string().max(100),
  perServing: z.object(nutrition), costPerServing: z.number().nonnegative(),
  currency: z.string().length(3), vegetarian: z.boolean(), vegan: z.boolean(), halal: z.boolean(),
  allergens: z.array(id).max(32), ingredients: z.array(ingredient).max(50),
  method: z.array(z.string().max(1500)).max(20),
  minServings: z.number().positive(), maxServings: z.number().positive(),
});
const plannedMeal = z.object({
  ...nutrition, slot, recipe, servings: z.number().positive(), cost: z.number().nonnegative(),
});
const answer = z.union([z.string().max(256), z.number(), z.array(z.string().max(128)).max(32), z.null()]);
const answers = z.object({
  name: answer, region: answer, goal: answer, sex: answer, age: answer,
  height: answer, weight: answer, activity: answer, dietary: answer, health: answer, budget: answer,
  emailSetup: z.literal("skipped"),
}).partial();

const menuRecipes = z.record(tier, z.record(slot, id));

const accountState = z.object({
  answers,
  region: z.string().length(2),
  seed: id,
  dayNonce: z.number().int().nonnegative(),
  rotateMealsDaily: z.boolean().optional(),
  mealRotation: z.object({ date, current: menuRecipes, previous: menuRecipes }).nullable().optional(),
  shoppingChecklist: z.object({
    scope: z.string().max(512),
    checked: z.array(z.string().max(512)).max(1000),
  }).nullable().optional(),
  tier,
  excludedRecipeIds: z.array(id).max(1000),
  recentBySlot: z.record(slot, z.array(id).max(8)),
  weighIns: z.array(z.object({ date, weightKg: z.number().positive().max(400) })),
  currentPlan: z.object({ date, meals: z.array(plannedMeal).max(4), currency: z.string().length(3) }).nullable().optional(),
  logs: z.array(z.object({
    id, date,
    label: z.string().max(256),
    grams: z.number().nonnegative(),
    ...nutrition,
    source: z.enum(["search", "plan", "manual"]),
    plannedMeal: z.object({ slot, recipeId: id, snapshot: plannedMeal.optional() }).optional(),
  })),
});
const writeState = z.object({
  userId: z.string().uuid(),
  revision: z.number().int().nonnegative().max(2_147_483_646),
  state: accountState,
});

export default async function syncRoutes(app: FastifyInstance) {
  const authenticated = { preHandler: [app.authenticate] };
  app.addHook("onRequest", async (_request, reply) => {
    reply.header("Cache-Control", "private, no-store");
  });

  app.get("/", authenticated, async (request) => {
    const row = await app.prisma.accountState.findUnique({
      where: { userId: request.auth!.userId },
      select: { revision: true, state: true },
    });
    return { userId: request.auth!.userId, ...(row ?? { revision: 0, state: null }) };
  });

  app.post("/open", authenticated, async (request) => {
    const { email } = z.object({ email: z.string().trim().email().max(254) }).parse(request.body);
    const user = await app.prisma.user.findFirst({
      where: { id: request.auth!.userId, email: email.toLowerCase() },
      select: { id: true, accountState: { select: { revision: true, state: true } } },
    });
    if (!user?.accountState) throw new NotFoundError("No saved plan was found for this email in this browser.", "plan-not-found");
    return { userId: user.id, ...user.accountState };
  });

  app.put("/", { ...authenticated, bodyLimit: 4 * 1024 * 1024 }, async (request) => {
    const userId = request.auth!.userId;
    const { revision, state, userId: expectedUser } = writeState.parse(request.body);
    if (userId !== expectedUser) throw new ConflictError("The signed-in account changed.", "account-changed");
    const nextRevision = revision + 1;
    if (revision > 0 && state.shoppingChecklist === undefined) {
      // A deployed client may still be open while the new version rolls out.
      const existing = await app.prisma.accountState.findUnique({
        where: { userId, revision },
        select: { state: true },
      });
      const stored = existing?.state;
      if (stored && typeof stored === "object" && "shoppingChecklist" in stored) {
        const checklist = accountState.shape.shoppingChecklist.safeParse(stored.shoppingChecklist);
        if (checklist.success) state.shoppingChecklist = checklist.data;
      }
    }

    const result = revision === 0
      ? await app.prisma.accountState.createMany({
          data: { userId, revision: nextRevision, state },
          skipDuplicates: true,
        })
      : await app.prisma.accountState.updateMany({
          where: { userId, revision },
          data: { revision: nextRevision, state },
        });

    if (result.count !== 1) {
      throw new ConflictError("A newer copy of your data was saved on another device.", "sync-conflict");
    }
    return { revision: nextRevision };
  });
}
