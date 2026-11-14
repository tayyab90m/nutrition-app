import { z } from "zod";
import { paginationQuerySchema } from "../../utils/pagination";

export const logBodySchema = z
  .object({
    /** A row in the shared food table; the server then does the conversion. */
    foodId: z.string().min(1).max(128).optional(),
    /** A dish from the recipe pool, logged by servings rather than grams. */
    recipeId: z.string().min(1).max(128).optional(),
    servings: z.number().positive().max(20).optional(),
    /** A portion label from that food, instead of grams. */
    portion: z.string().min(1).max(64).optional(),
    grams: z.number().positive().max(10000).optional(),
    /** Free-text entry, when the food is not in the table. */
    name: z.string().min(1).max(200).optional(),
    kcal: z.number().min(0).max(20000).optional(),
    proteinG: z.number().min(0).max(2000).optional(),
    fatG: z.number().min(0).max(2000).optional(),
    carbsG: z.number().min(0).max(2000).optional(),
    slot: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
    source: z.enum(["text", "barcode", "photo", "recipe"]).default("text"),
    loggedAt: z.string().datetime().optional(),
  })
  .refine(
    (value) =>
      value.foodId !== undefined ||
      value.recipeId !== undefined ||
      value.name !== undefined,
    { message: "Provide a foodId, a recipeId, or a name" },
  );
export type LogBody = z.infer<typeof logBodySchema>;

export const logQuerySchema = paginationQuerySchema.extend({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});
export type LogQuery = z.infer<typeof logQuerySchema>;
