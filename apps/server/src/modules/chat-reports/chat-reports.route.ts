import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import { idParams } from "../../schemas/http.js";
import {
  listChatReportsForStaff,
  resolveChatReportForStaff,
  submitChatReport,
} from "./chat-reports.controller.js";
import { createReportBody, createReportListQuery } from "./chat-reports.schema.js";

export function memberChatReportRoutes(app: FastifyInstance) {
  const { bodyLimitBytes, maxReasonLength } = app.constants.chatReports;
  app
    .withTypeProvider<TypeBoxTypeProvider>()
    .post(
      "/reports",
      { bodyLimit: bodyLimitBytes, schema: { body: createReportBody(maxReasonLength) } },
      submitChatReport,
    );
}

export const chatReportRoutes: FastifyPluginAsync = async (app) => {
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  const reportListQuery = createReportListQuery(app.constants.chatReports.statuses);
  router.get(
    "/",
    { prefixTrailingSlash: "no-slash", schema: { querystring: reportListQuery } },
    listChatReportsForStaff,
  );
  router.patch("/:id", { schema: { params: idParams } }, resolveChatReportForStaff);
};
