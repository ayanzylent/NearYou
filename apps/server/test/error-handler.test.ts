import assert from "node:assert/strict";
import { Writable } from "node:stream";
import test from "node:test";
import Fastify from "fastify";
import { ApiError } from "../src/lib/http.js";
import { errorHandlerPlugin } from "../src/plugins/error-handler.plugin.js";
import { loggerOptions } from "../src/plugins/logger.plugin.js";

function createLogCollector() {
  const entries: Record<string, unknown>[] = [];
  let buffer = "";
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.trim()) entries.push(JSON.parse(line) as Record<string, unknown>);
      }
      callback();
    },
  });
  return { entries, stream };
}

test("errorHandlerPlugin logs sanitized server errors with causes while keeping HTTP responses minimal", async () => {
  const { entries, stream } = createLogCollector();
  const app = Fastify({ logger: { ...loggerOptions, stream } });
  await app.register(errorHandlerPlugin);

  app.get("/boom", async () => {
    throw Object.assign(new Error("Database connection lost"), {
      code: "ECONNREFUSED",
      headers: { cookie: "secret" },
      path: "/secret",
    });
  });
  app.get("/wrapped", async () => {
    throw new ApiError(503, "MEDIA_UNAVAILABLE", { cause: new Error("R2 AccessDenied") });
  });
  app.get("/client-error", async () => {
    throw new ApiError(404, "IMAGE_NOT_FOUND");
  });

  const boom = await app.inject({ method: "GET", url: "/boom" });
  assert.equal(boom.statusCode, 500);
  assert.deepEqual(boom.json(), { success: false, error: "INTERNAL_ERROR", statusCode: 500 });

  const wrapped = await app.inject({ method: "GET", url: "/wrapped" });
  assert.equal(wrapped.statusCode, 503);
  assert.deepEqual(wrapped.json(), {
    success: false,
    error: "MEDIA_UNAVAILABLE",
    statusCode: 503,
  });

  const client = await app.inject({ method: "GET", url: "/client-error" });
  assert.equal(client.statusCode, 404);
  assert.deepEqual(client.json(), { success: false, error: "IMAGE_NOT_FOUND", statusCode: 404 });

  const errorLogs = entries.filter((entry) => entry.level === 50);
  assert.equal(errorLogs.length, 2);

  const boomErr = errorLogs[0]?.err as Record<string, unknown>;
  assert.equal(boomErr.message, "Database connection lost");
  assert.equal(boomErr.code, "ECONNREFUSED");
  assert.equal(boomErr.headers, "[Redacted]");
  assert.equal(boomErr.path, "[Redacted]");

  const wrappedErr = errorLogs[1]?.err as Record<string, unknown>;
  assert.equal(wrappedErr.message, "MEDIA_UNAVAILABLE: R2 AccessDenied");
  assert.match(String(wrappedErr.stack), /caused by: Error: R2 AccessDenied/);

  await app.close();
});
