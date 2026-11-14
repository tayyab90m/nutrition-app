import fp from "fastify-plugin";
import type {
  FastifyError,
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import { ZodError } from "zod";
import { Prisma } from "@nutrifree/db";
import { NoFeasiblePlanError } from "@nutrifree/engine";
import { AppError } from "../utils/errors";

interface JsonErrorBody {
  error: {
    message: string;
    statusCode: number;
    code?: string;
    details?: unknown;
  };
}

function send(
  reply: FastifyReply,
  statusCode: number,
  message: string,
  options: { code?: string; details?: unknown } = {},
) {
  const body: JsonErrorBody = { error: { message, statusCode } };
  if (options.code) body.error.code = options.code;
  if (options.details !== undefined) body.error.details = options.details;
  return reply.code(statusCode).send(body);
}

export default fp(async function errorHandlerPlugin(fastify: FastifyInstance) {
  fastify.setErrorHandler(
    (
      error: FastifyError | Error,
      request: FastifyRequest,
      reply: FastifyReply,
    ) => {
      if (error instanceof AppError) {
        return send(reply, error.statusCode, error.message, {
          code: error.code,
        });
      }

      // The solver refusing to build a day is a real answer, not a fault: the
      // user's rules leave no dish for that slot, and they are told plainly.
      if (error instanceof NoFeasiblePlanError) {
        return send(reply, 422, error.message, {
          code: "no-feasible-plan",
          details: { slot: error.slot, tier: error.tier },
        });
      }

      if (error instanceof ZodError) {
        return send(reply, 400, "Validation failed", {
          code: "validation-failed",
          details: error.flatten(),
        });
      }

      if ((error as FastifyError).validation) {
        return send(reply, 400, error.message, {
          code: "validation-failed",
          details: (error as FastifyError).validation,
        });
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          const target = (error.meta?.target as string[] | undefined)?.join(
            ", ",
          );
          return send(
            reply,
            409,
            `A record with this ${target ?? "value"} already exists`,
            { code: "conflict" },
          );
        }
        if (error.code === "P2025") {
          return send(reply, 404, "Resource not found", { code: "not-found" });
        }
        if (error.code === "P2003") {
          return request.method === "DELETE"
            ? send(
                reply,
                409,
                "Cannot delete this record because other records still depend on it",
                { code: "conflict" },
              )
            : send(reply, 400, "A referenced record does not exist", {
                code: "bad-reference",
              });
        }
      }

      const statusCode = (error as FastifyError).statusCode ?? 500;

      if (statusCode >= 500) {
        // The stack stays in our logs. The client gets a sentence.
        fastify.log.error({ err: error, url: request.url }, "request failed");
        return send(reply, statusCode, "Internal server error", {
          code: "internal",
        });
      }

      return send(reply, statusCode, error.message);
    },
  );

  fastify.setNotFoundHandler((request: FastifyRequest, reply: FastifyReply) =>
    send(reply, 404, `Route ${request.method} ${request.url} not found`, {
      code: "not-found",
    }),
  );
});
