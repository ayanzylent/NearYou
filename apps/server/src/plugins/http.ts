import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import { registerAjvFormats, Type, TypeBoxValidatorCompiler } from "@fastify/type-provider-typebox";
import type { FastifyInstance } from "fastify";
import type { Database } from "../lib/database.js";
import { ApiError } from "../lib/http.js";

export async function registerHttp(app: FastifyInstance, webOrigin: string, db?: Database["db"]) {
  registerAjvFormats();
  app.setValidatorCompiler(TypeBoxValidatorCompiler);
  await app.register(cors, { origin: webOrigin, credentials: false });
  await app.register(helmet);
  await app.register(multipart);

  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/api/v1/")) return;
    reply.header("cache-control", "private, no-store");
    if (
      ["POST", "PUT", "PATCH", "DELETE"].includes(request.method) &&
      request.headers.origin !== webOrigin
    ) {
      throw new ApiError(403, "ORIGIN_FORBIDDEN");
    }
  });
  app.setErrorHandler((error, request, reply) => {
    const typedError = error as { statusCode?: number; code?: string; validation?: unknown };
    let statusCode = typedError.statusCode ?? 500;
    if (statusCode < 400 || statusCode > 599) statusCode = 500;
    const code =
      error instanceof ApiError
        ? error.code
        : typedError.validation
          ? "INVALID_REQUEST"
          : statusCode === 413
            ? "REQUEST_TOO_LARGE"
            : statusCode < 500
              ? "INVALID_REQUEST"
              : "INTERNAL_ERROR";
    if (statusCode >= 500)
      request.log.error({ code, route: request.routeOptions.url }, "Request failed");
    void reply.code(statusCode).send({ success: false, error: code, statusCode });
  });
  app.setNotFoundHandler((request, reply) => {
    const disabled =
      !db && (request.url.startsWith("/api/v1/") || request.url.startsWith("/api/auth/"));
    const statusCode = disabled ? 503 : 404;
    return reply.code(statusCode).send({
      success: false,
      error: disabled ? "ONBOARDING_NOT_CONFIGURED" : "NOT_FOUND",
      statusCode,
    });
  });

  app.get(
    "/health",
    { schema: { response: { 200: Type.Object({ status: Type.Literal("ok") }) } } },
    async () => ({ status: "ok" }),
  );
  app.get(
    "/health/ready",
    {
      schema: {
        response: {
          200: Type.Object({ status: Type.Literal("ready") }),
          503: Type.Object({ status: Type.Literal("unavailable") }),
        },
      },
    },
    async (_request, reply) => {
      const ready = await db?.command({ ping: 1 }, { timeoutMS: 2_000 }).catch(() => undefined);
      if (!ready) return reply.code(503).send({ status: "unavailable" });
      return { status: "ready" };
    },
  );
}
