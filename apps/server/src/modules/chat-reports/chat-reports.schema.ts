import { type Static, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { chatCursor, objectId } from "../../schemas/http.js";

export function createReportBody(maxReasonLength: number) {
  return Type.Object(
    {
      targetUserId: objectId,
      conversationId: Type.Optional(objectId),
      messageId: Type.Optional(objectId),
      reason: Type.String({ minLength: 1, maxLength: maxReasonLength }),
    },
    { additionalProperties: false },
  );
}

export type ReportInput = Static<ReturnType<typeof createReportBody>>;

export function createReportListQuery(statuses: Constants["chatReports"]["statuses"]) {
  return Type.Object(
    {
      cursor: chatCursor,
      status: Type.Optional(Type.Union(statuses.map((status) => Type.Literal(status)))),
    },
    { additionalProperties: false },
  );
}

export const openCountResponse = Type.Object({
  open: Type.Integer({ minimum: 0 }),
});
