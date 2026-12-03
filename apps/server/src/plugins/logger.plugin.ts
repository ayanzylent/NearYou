import type { FastifyServerOptions } from "fastify";

export const loggerOptions = {
  serializers: {
    req: (request) => ({ method: request.method, url: request.url?.split("?", 1)[0] }),
  },
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
    "path",
    "err.headers",
    "err.path",
    "err.config",
    "err.request",
    "err.body",
  ],
} satisfies FastifyServerOptions["logger"];
