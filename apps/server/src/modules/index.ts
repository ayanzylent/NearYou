import { Type } from "@fastify/type-provider-typebox";
import type { FastifyInstance } from "fastify";
import mongoose from "mongoose";
import { ApiError } from "../lib/http.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles, requireAccountStatus } from "../middleware/permissions.middleware.js";
import { accountModerationRoutes } from "./account-moderation/account-moderation.route.js";
import { chatRoutes } from "./chat/chat.route.js";
import { chatReportRoutes, memberChatReportRoutes } from "./chat-reports/chat-reports.route.js";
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
  const webOrigin = new URL(app.env.WEB_ORIGIN).origin;
  app.addHook("onRequest", async ({ headers, method, routeOptions, url }) => {
    if (headers.origin === webOrigin) return;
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
      await api.register(onboardingRoutes, { prefix: "/user/onboarding" });
      await api.register(mediaRoutes, { prefix: "/user/onboarding/media" });

      await api.register(
        async (chat) => {
          const chatChecks = [authorizeRoles("member"), requireAccountStatus("approved")];
          for (const check of chatChecks) chat.addHook("onRequest", check);
          chatRoutes(chat, async (request) => {
            await authenticate(request);
            for (const check of chatChecks) await check(request);
          });
          discoveryRoutes(chat);
          memberChatReportRoutes(chat);
        },
        { prefix: "/user/chat" },
      );

      await api.register(
        async (staff) => {
          staff.addHook("onRequest", requireAccountStatus("active"));
          staff.addHook("onRequest", authorizeRoles(...staff.constants.account.staffRoles));
          await staff.register(profileReviewRoutes, { prefix: "/reviews" });
          await staff.register(chatReportRoutes, { prefix: "/chat-reports" });
        },
        { prefix: "/admin" },
      );

      await api.register(
        async (admin) => {
          admin.addHook("onRequest", requireAccountStatus("active"));
          admin.addHook("onRequest", authorizeRoles("admin"));
          await admin.register(staffManagementRoutes, { prefix: "/staff" });
          accountModerationRoutes(admin);
        },
        { prefix: "/admin" },
      );
    },
    { prefix: "/api/v1" },
  );
}
