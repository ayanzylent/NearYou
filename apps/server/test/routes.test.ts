import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import cors from "@fastify/cors";
import { registerAjvFormats, TypeBoxValidatorCompiler } from "@fastify/type-provider-typebox";
import websocket from "@fastify/websocket";
import Fastify from "fastify";
import { createCorsOptions } from "../src/app.js";
import { registerRoutes } from "../src/modules/index.js";
import type { SessionUser } from "../src/plugins/auth.plugin.js";
import { constantsPlugin } from "../src/plugins/constants.plugin.js";
import { parseOriginList } from "../src/plugins/env.plugin.js";
import { errorHandlerPlugin } from "../src/plugins/error-handler.plugin.js";

const webOrigin = "http://localhost:3000";
const validObjectId = "507f1f77bcf86cd799439011";

async function createRouteTestApp(configuredOrigins = webOrigin) {
  const app = Fastify();
  registerAjvFormats();
  app.setValidatorCompiler(TypeBoxValidatorCompiler);
  await app.register(constantsPlugin);
  app.decorate("env", { WEB_ORIGIN: configuredOrigins } as typeof app.env);
  await app.register(errorHandlerPlugin);
  await app.register(websocket, {
    options: { maxPayload: app.constants.chat.socketMaxPayloadBytes, perMessageDeflate: false },
  });
  await app.register(cors, createCorsOptions(parseOriginList(configuredOrigins)));
  app.decorate("authApi", {
    async getSession({ headers }: { headers: Headers }) {
      const claim = headers.get("x-test-auth");
      if (!claim) return null;
      const [id, role, status] = claim.split(":") as [
        string,
        SessionUser["role"],
        SessionUser["status"],
      ];
      return { user: { id, role, status } };
    },
  });
  await registerRoutes(app);
  await app.ready();
  return app;
}

function headersFor(auth?: string, json = false) {
  return {
    origin: webOrigin,
    ...(auth && { "x-test-auth": auth }),
    ...(json && { "content-type": "application/json" }),
  };
}

test("decoupled module routes resolve at dedicated prefixes and reject legacy nested paths", async () => {
  const app = await createRouteTestApp();

  const chatAccess = await app.inject({
    method: "GET",
    url: "/api/v1/chat/access",
    headers: headersFor(`${validObjectId}:member:approved`),
  });
  assert.equal(chatAccess.statusCode, 200);
  assert.deepEqual(chatAccess.json(), {
    success: true,
    data: { userId: validObjectId },
    statusCode: 200,
  });

  const legacyPaths = [
    ["GET", "/api/v1/user/onboarding"],
    ["POST", "/api/v1/user/onboarding/media/uploads"],
    ["GET", `/api/v1/user/onboarding/media/${validObjectId}`],
    ["GET", `/api/v1/onboarding/media/${validObjectId}`],
    ["POST", `/api/v1/media/uploads/${validObjectId}/complete`],
    ["PUT", "/api/v1/onboarding/gallery"],
    ["GET", "/api/v1/user/chat/access"],
    ["GET", "/api/v1/user/chat/discover"],
    ["GET", `/api/v1/user/chat/discover/${validObjectId}/photo`],
    ["GET", `/api/v1/discover/${validObjectId}/photo`],
    ["GET", `/api/v1/admin/reviews/${validObjectId}/media/${validObjectId}`],
    ["POST", "/api/v1/user/chat/reports"],
  ] as const;

  for (const [method, url] of legacyPaths) {
    const response = await app.inject({
      method,
      url,
      headers: headersFor(`${validObjectId}:member:approved`, method !== "GET"),
      ...(method !== "GET" && { payload: {} }),
    });
    assert.equal(response.statusCode, 404, `${method} ${url} should return 404`);
  }

  const mountedChecks = [
    ["POST", "/api/v1/media/uploads", `${validObjectId}:member:active`, {}],
    ["POST", "/api/v1/media/uploads", `${validObjectId}:member:approved`, {}],
    ["POST", "/api/v1/media/uploads/complete", `${validObjectId}:member:active`, {}],
    ["POST", "/api/v1/media/uploads/complete", `${validObjectId}:member:approved`, {}],
    ["PUT", "/api/v1/onboarding/photos", `${validObjectId}:member:active`, {}],
    ["PUT", "/api/v1/account/details", `${validObjectId}:member:approved`, {}],
    ["PUT", "/api/v1/account/photos", `${validObjectId}:member:approved`, {}],
    ["GET", "/api/v1/discover?cursor=!", `${validObjectId}:member:approved`],
    ["POST", "/api/v1/reports", `${validObjectId}:member:approved`, {}],
    ["GET", "/api/v1/admin/reviews?cursor=bad", `${validObjectId}:staff:active`],
    ["GET", "/api/v1/admin/reviews/bad", `${validObjectId}:staff:active`],
    ["GET", "/api/v1/admin/chat-reports?status=bad", `${validObjectId}:staff:active`],
    ["POST", "/api/v1/admin/staff", `${validObjectId}:admin:active`, {}],
    ["GET", "/api/v1/admin/users?status=bad", `${validObjectId}:admin:active`],
    ["GET", "/api/v1/admin/users?limit=99", `${validObjectId}:admin:active`],
    ["PATCH", `/api/v1/admin/users/${validObjectId}/status`, `${validObjectId}:admin:active`, {}],
  ] as const;

  for (const [method, url, auth, payload] of mountedChecks) {
    const response = await app.inject({
      method,
      url,
      headers: headersFor(auth, payload !== undefined),
      ...(payload !== undefined && { payload }),
    });
    assert.equal(
      response.statusCode,
      400,
      `${method} ${url} should match route and fail schema validation`,
    );
  }

  await app.close();
});

test("encapsulated module guards enforce authentication, roles, and account statuses independently", async () => {
  const app = await createRouteTestApp();

  const cases = [
    ["POST", "/api/v1/media/uploads", undefined, 401, "SIGN_IN_REQUIRED"],
    ["POST", "/api/v1/media/uploads", `${validObjectId}:staff:active`, 403, "ROLE_FORBIDDEN"],
    ["POST", "/api/v1/media/uploads", `${validObjectId}:member:pending`, 403, "ACCOUNT_RESTRICTED"],
    ["POST", "/api/v1/media/uploads", `${validObjectId}:member:banned`, 403, "ACCOUNT_RESTRICTED"],
    [
      "POST",
      "/api/v1/media/uploads",
      `${validObjectId}:member:suspended`,
      403,
      "ACCOUNT_RESTRICTED",
    ],
    ["POST", "/api/v1/media/uploads/complete", undefined, 401, "SIGN_IN_REQUIRED"],
    [
      "POST",
      "/api/v1/media/uploads/complete",
      `${validObjectId}:staff:active`,
      403,
      "ROLE_FORBIDDEN",
    ],
    [
      "POST",
      "/api/v1/media/uploads/complete",
      `${validObjectId}:member:pending`,
      403,
      "ACCOUNT_RESTRICTED",
    ],
    [
      "POST",
      "/api/v1/media/uploads/complete",
      `${validObjectId}:member:banned`,
      403,
      "ACCOUNT_RESTRICTED",
    ],
    ["GET", "/api/v1/account", undefined, 401, "SIGN_IN_REQUIRED"],
    ["GET", "/api/v1/account", `${validObjectId}:staff:active`, 403, "ROLE_FORBIDDEN"],
    ["GET", "/api/v1/account", `${validObjectId}:admin:active`, 403, "ROLE_FORBIDDEN"],
    ["GET", "/api/v1/account", `${validObjectId}:member:active`, 403, "ACCOUNT_RESTRICTED"],
    ["GET", "/api/v1/account", `${validObjectId}:member:pending`, 403, "ACCOUNT_RESTRICTED"],
    [
      "GET",
      "/api/v1/account",
      `${validObjectId}:member:changes_requested`,
      403,
      "ACCOUNT_RESTRICTED",
    ],
    ["GET", "/api/v1/account", `${validObjectId}:member:suspended`, 403, "ACCOUNT_RESTRICTED"],
    ["GET", "/api/v1/account", `${validObjectId}:member:banned`, 403, "ACCOUNT_RESTRICTED"],
    ["PUT", "/api/v1/account/details", `${validObjectId}:member:active`, 403, "ACCOUNT_RESTRICTED"],
    ["PUT", "/api/v1/account/photos", `${validObjectId}:member:pending`, 403, "ACCOUNT_RESTRICTED"],
    ["DELETE", "/api/v1/account", undefined, 401, "SIGN_IN_REQUIRED"],
    ["DELETE", "/api/v1/account", `${validObjectId}:staff:active`, 403, "ROLE_FORBIDDEN"],
    ["DELETE", "/api/v1/account", `${validObjectId}:member:active`, 403, "ACCOUNT_RESTRICTED"],
    ["DELETE", "/api/v1/account", `${validObjectId}:member:pending`, 403, "ACCOUNT_RESTRICTED"],
    ["DELETE", "/api/v1/account", `${validObjectId}:member:suspended`, 403, "ACCOUNT_RESTRICTED"],
    ["DELETE", "/api/v1/account", `${validObjectId}:member:banned`, 403, "ACCOUNT_RESTRICTED"],
    ["GET", "/api/v1/onboarding", `${validObjectId}:staff:active`, 403, "ROLE_FORBIDDEN"],
    [
      "PUT",
      "/api/v1/onboarding/details",
      `${validObjectId}:member:banned`,
      403,
      "ACCOUNT_RESTRICTED",
    ],
    ["GET", "/api/v1/discover", `${validObjectId}:member:active`, 403, "ACCOUNT_RESTRICTED"],
    ["GET", "/api/v1/discover", `${validObjectId}:staff:active`, 403, "ROLE_FORBIDDEN"],
    ["GET", "/api/v1/chat/access", `${validObjectId}:member:pending`, 403, "ACCOUNT_RESTRICTED"],
    ["POST", "/api/v1/reports", `${validObjectId}:member:active`, 403, "ACCOUNT_RESTRICTED"],
    ["GET", "/api/v1/admin/reviews", `${validObjectId}:member:approved`, 403, "ROLE_FORBIDDEN"],
    [
      "GET",
      "/api/v1/admin/reviews/count",
      `${validObjectId}:member:approved`,
      403,
      "ROLE_FORBIDDEN",
    ],
    ["GET", "/api/v1/admin/reviews", `${validObjectId}:staff:suspended`, 403, "ACCOUNT_RESTRICTED"],
    [
      "GET",
      "/api/v1/admin/chat-reports",
      `${validObjectId}:member:approved`,
      403,
      "ROLE_FORBIDDEN",
    ],
    [
      "GET",
      "/api/v1/admin/chat-reports/count",
      `${validObjectId}:member:approved`,
      403,
      "ROLE_FORBIDDEN",
    ],
    ["GET", "/api/v1/admin/staff", `${validObjectId}:staff:active`, 403, "ROLE_FORBIDDEN"],
    ["GET", "/api/v1/admin/users", `${validObjectId}:staff:active`, 403, "ROLE_FORBIDDEN"],
    ["GET", "/api/v1/admin/users", `${validObjectId}:admin:suspended`, 403, "ACCOUNT_RESTRICTED"],
    [
      "PATCH",
      `/api/v1/admin/users/${validObjectId}/status`,
      `${validObjectId}:staff:active`,
      403,
      "ROLE_FORBIDDEN",
    ],
    [
      "PATCH",
      `/api/v1/admin/users/${validObjectId}/status`,
      `${validObjectId}:admin:suspended`,
      403,
      "ACCOUNT_RESTRICTED",
    ],
  ] as const;

  for (const [method, url, auth, expectedStatus, expectedCode] of cases) {
    const response = await app.inject({
      method,
      url,
      headers: headersFor(auth, method !== "GET"),
      ...(method !== "GET" && { payload: {} }),
    });
    assert.equal(response.statusCode, expectedStatus, `${method} ${url} (${auth ?? "anon"})`);
    assert.equal(response.json().error, expectedCode);
  }

  await app.close();
});

test("server modules follow 4-file feature layout and decouple discovery and media controllers", () => {
  const modulesDir = path.resolve(import.meta.dirname, "../src/modules");
  const featureDirs = readdirSync(modulesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  for (const feature of featureDirs) {
    const files = readdirSync(path.join(modulesDir, feature)).sort();
    assert.deepEqual(files, [
      `${feature}.controller.ts`,
      `${feature}.route.ts`,
      `${feature}.schema.ts`,
      `${feature}.service.ts`,
    ]);
  }

  const chatService = readFileSync(path.join(modulesDir, "chat/chat.service.ts"), "utf8");
  const reportsService = readFileSync(
    path.join(modulesDir, "chat-reports/chat-reports.service.ts"),
    "utf8",
  );
  const mediaRoute = readFileSync(path.join(modulesDir, "media/media.route.ts"), "utf8");
  const mediaController = readFileSync(path.join(modulesDir, "media/media.controller.ts"), "utf8");
  const mediaService = readFileSync(path.join(modulesDir, "media/media.service.ts"), "utf8");
  const onboardingService = readFileSync(
    path.join(modulesDir, "onboarding/onboarding.service.ts"),
    "utf8",
  );
  const httpLib = readFileSync(path.resolve(modulesDir, "../lib/http.ts"), "utf8");
  assert.equal(chatService.includes("discovery.service"), false);
  assert.equal(reportsService.includes("discovery.service"), false);
  assert.equal(mediaRoute.includes("onboarding"), false);
  assert.equal(mediaController.includes("onboarding"), false);
  assert.equal(mediaService.includes("onboarding"), false);
  assert.equal(onboardingService.includes("loadUploadDraft"), false);
  assert.equal(onboardingService.includes("attachUpload"), false);
  assert.equal(httpLib.includes("sendPrivateImage"), false);
});

test("CORS preflight and API origin guards support multiple configured UI origins across all write methods", async () => {
  const app = await createRouteTestApp("https://example.com, https://app.example.com");

  for (const allowedOrigin of ["https://example.com", "https://app.example.com"]) {
    for (const method of ["PUT", "PATCH", "DELETE", "POST"]) {
      const preflight = await app.inject({
        method: "OPTIONS",
        url: "/api/v1/account/details",
        headers: {
          origin: allowedOrigin,
          "access-control-request-method": method,
          "access-control-request-headers": "content-type,if-match",
        },
      });
      assert.equal(
        preflight.statusCode,
        204,
        `${method} preflight should succeed for ${allowedOrigin}`,
      );
      assert.equal(preflight.headers["access-control-allow-origin"], allowedOrigin);
      assert.equal(preflight.headers["access-control-allow-credentials"], "true");
      assert.ok(String(preflight.headers["access-control-allow-methods"]).includes(method));
      assert.equal(preflight.headers["access-control-allow-headers"], "content-type,if-match");
    }

    const allowedWrite = await app.inject({
      method: "PUT",
      url: "/api/v1/account/details",
      headers: {
        origin: allowedOrigin,
        "x-test-auth": `${validObjectId}:member:approved`,
        "content-type": "application/json",
      },
      payload: {},
    });
    assert.equal(allowedWrite.statusCode, 400);
    assert.equal(allowedWrite.headers["access-control-allow-origin"], allowedOrigin);
    assert.equal(allowedWrite.headers["access-control-allow-credentials"], "true");
  }

  const disallowedPreflight = await app.inject({
    method: "OPTIONS",
    url: "/api/v1/account/details",
    headers: {
      origin: "https://evil.example.com",
      "access-control-request-method": "PUT",
    },
  });
  assert.equal(disallowedPreflight.headers["access-control-allow-origin"], undefined);

  const disallowedWrite = await app.inject({
    method: "PUT",
    url: "/api/v1/account/details",
    headers: {
      origin: "https://evil.example.com",
      "x-test-auth": `${validObjectId}:member:approved`,
      "content-type": "application/json",
    },
    payload: {},
  });
  assert.equal(disallowedWrite.statusCode, 403);
  assert.equal(disallowedWrite.json().error, "ORIGIN_FORBIDDEN");

  const disallowedSocket = await app.inject({
    method: "GET",
    url: "/api/v1/chat/events",
    headers: {
      origin: "https://evil.example.com",
      "x-test-auth": `${validObjectId}:member:approved`,
    },
  });
  assert.equal(disallowedSocket.statusCode, 403);
  assert.equal(disallowedSocket.json().error, "ORIGIN_FORBIDDEN");

  await app.close();
});
