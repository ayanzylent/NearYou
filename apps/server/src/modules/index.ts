import { Type } from "@fastify/type-provider-typebox";
import type { FastifyInstance } from "fastify";
import mongoose from "mongoose";
import { ApiError } from "../lib/http.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { parseOriginList } from "../plugins/env.plugin.js";
import { accountRoutes } from "./account/account.route.js";
import { accountModerationRoutes } from "./account-moderation/account-moderation.route.js";
import { chatRoutes } from "./chat/chat.route.js";
import { chatReportRoutes, memberReportRoutes } from "./chat-reports/chat-reports.route.js";
import { discoveryRoutes } from "./discovery/discovery.route.js";
import { mediaRoutes } from "./media/media.route.js";
import { onboardingRoutes } from "./onboarding/onboarding.route.js";
import { profileReviewRoutes } from "./profile-review/profile-review.route.js";
import { staffManagementRoutes } from "./staff-management/staff-management.route.js";

declare module "fastify" {
  interface FastifyContextConfig {
    requireOrigin?: boolean;
  }
}

export async function registerRoutes(app: FastifyInstance) {
  const allowedOrigins = new Set(parseOriginList(app.env.WEB_ORIGIN));
  app.addHook("onRequest", async ({ headers, method, routeOptions, url }) => {
    if (headers.origin && allowedOrigins.has(headers.origin)) return;
    const apiWrite =
      url.startsWith("/api/v1/") && ["POST", "PUT", "PATCH", "DELETE"].includes(method);
    if (apiWrite || routeOptions.config.requireOrigin) throw new ApiError(403, "ORIGIN_FORBIDDEN");
  });

  app.get(
    "/health",
    {
      schema: { tags: ["Health"], response: { 200: Type.Object({ status: Type.Literal("ok") }) } },
    },
    async () => ({ status: "ok" }),
  );
  app.get(
    "/health/ready",
    {
      schema: {
        tags: ["Health"],
        response: {
          200: Type.Object({ status: Type.Literal("ready") }),
          503: Type.Object({ status: Type.Literal("unavailable") }),
        },
      },
    },
    async (_request, reply) => {
      const ready = await mongoose.connection.db
        ?.command({ ping: 1 }, { timeoutMS: app.constants.server.readinessTimeoutMs })
        .catch(() => undefined);
      if (!ready) return reply.code(503).send({ status: "unavailable" });
      return { status: "ready" };
    },
  );

  await app.register(
    async (api) => {
      api.decorateRequest("auth", null);
      api.addHook("onRequest", authenticate);

      await api.register(mediaRoutes, { prefix: "/media" });
      await api.register(onboardingRoutes, { prefix: "/onboarding" });
      await api.register(accountRoutes, { prefix: "/account" });
      await api.register(discoveryRoutes, { prefix: "/discover" });
      await api.register(chatRoutes, { prefix: "/chat" });
      await api.register(memberReportRoutes, { prefix: "/reports" });

      await api.register(profileReviewRoutes, { prefix: "/admin/reviews" });
      await api.register(chatReportRoutes, { prefix: "/admin/chat-reports" });
      await api.register(staffManagementRoutes, { prefix: "/admin/staff" });
      await api.register(accountModerationRoutes, { prefix: "/admin/users" });
    },
    { prefix: "/api/v1" },
  );
}
