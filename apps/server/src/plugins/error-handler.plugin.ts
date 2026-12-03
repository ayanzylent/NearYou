import type { FastifyError } from "fastify";
import fp from "fastify-plugin";
import { ApiError } from "../lib/http.js";

function errorCode(error: FastifyError, statusCode: number) {
  if (error instanceof ApiError) return error.code;
  if (error.validation) return "INVALID_REQUEST";
  if (statusCode === 413) return "REQUEST_TOO_LARGE";
  return statusCode < 500 ? "INVALID_REQUEST" : "INTERNAL_ERROR";
}

export const errorHandlerPlugin = fp(
  async function errorHandlerPlugin(app) {
    app.setErrorHandler<FastifyError>((error, request, reply) => {
      let statusCode = error.statusCode ?? 500;
      if (statusCode < 400 || statusCode > 599) statusCode = 500;
      const code = errorCode(error, statusCode);
      if (statusCode >= 500) {
        request.log.error({ err: error, code, route: request.routeOptions.url }, "Request failed");
      }
      void reply.code(statusCode).send({ success: false, error: code, statusCode });
    });
    app.setNotFoundHandler((_request, reply) =>
      reply.code(404).send({ success: false, error: "NOT_FOUND", statusCode: 404 }),
    );
  },
  { name: "error-handler" },
);
