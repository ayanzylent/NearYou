import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
import { idParams, response } from "../../schemas/http.js";
import {
  listChatReportsForStaff,
  openChatReportCount,
  resolveChatReportForStaff,
  submitChatReport,
} from "./chat-reports.controller.js";
import {
  createReportBody,
  createReportListQuery,
  openCountResponse,
} from "./chat-reports.schema.js";

export const memberReportRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, ["member"], ["approved"]);
  const { bodyLimitBytes, maxReasonLength } = app.constants.chatReports;
  app.withTypeProvider<TypeBoxTypeProvider>().post(
    "/",
    {
      prefixTrailingSlash: "no-slash",
      bodyLimit: bodyLimitBytes,
      schema: { tags: ["Reports"], body: createReportBody(maxReasonLength) },
    },
    submitChatReport,
  );
};

export const chatReportRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, app.constants.account.staffRoles, ["active"]);
  const tags = ["Admin Chat Reports"];
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  const reportListQuery = createReportListQuery(app.constants.chatReports.statuses);
  router.get(
    "/",
    { prefixTrailingSlash: "no-slash", schema: { tags, querystring: reportListQuery } },
    listChatReportsForStaff,
  );
  router.get(
    "/count",
    { schema: { tags, response: response(openCountResponse) } },
    openChatReportCount,
  );
  router.patch("/:id", { schema: { tags, params: idParams } }, resolveChatReportForStaff);
};
