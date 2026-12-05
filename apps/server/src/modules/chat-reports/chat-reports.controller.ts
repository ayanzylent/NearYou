import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyRequest } from "fastify";
import { ok } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { idParams } from "../../schemas/http.js";
import type { createReportListQuery, ReportInput } from "./chat-reports.schema.js";
import {
  countOpenReports,
  createChatReport,
  listChatReports,
  resolveChatReport,
} from "./chat-reports.service.js";

export async function submitChatReport(request: FastifyRequest<{ Body: ReportInput }>) {
  const id = authenticatedUserId(request);
  return ok(await createChatReport(id, request.body, request.server.constants.profile));
}

export async function listChatReportsForStaff(
  request: FastifyRequest<{ Querystring: Static<ReturnType<typeof createReportListQuery>> }>,
) {
  const { cursor, status } = request.query;
  const { pageSize } = request.server.constants.chatReports;
  return ok(await listChatReports(status ?? "open", pageSize, cursor));
}

export async function openChatReportCount() {
  return ok(await countOpenReports());
}

export async function resolveChatReportForStaff(
  request: FastifyRequest<{ Params: Static<typeof idParams> }>,
) {
  const staffId = authenticatedUserId(request);
  return ok(await resolveChatReport(request.params.id, staffId, request.server.constants.account));
}
