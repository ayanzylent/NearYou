import { Type } from "@fastify/type-provider-typebox";
import { chatCursor, objectId } from "../../schemas/http.js";

const idempotencyKey = Type.String({ format: "uuid", maxLength: 36 });
const sequenceQuery = Type.Optional(Type.String({ pattern: "^(0|[1-9][0-9]{0,15})$" }));
const sequence = Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER });
const connectionVersion = Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER });

export const conversationListQuery = Type.Object(
  { cursor: chatCursor },
  { additionalProperties: false },
);
export const invitationListQuery = Type.Object(
  {
    direction: Type.Union([Type.Literal("incoming"), Type.Literal("outgoing")]),
    cursor: chatCursor,
  },
  { additionalProperties: false },
);
export const createInvitationBody = Type.Object(
  { recipientId: objectId, clientRequestId: idempotencyKey },
  { additionalProperties: false },
);
export const messageListQuery = Type.Object(
  { beforeSeq: sequenceQuery, afterSeq: sequenceQuery },
  { additionalProperties: false },
);
export function createSendMessageBody(maxChatMessageLength: number) {
  return Type.Object(
    {
      clientMessageId: idempotencyKey,
      connectionVersion,
      text: Type.String({ minLength: 1, maxLength: maxChatMessageLength }),
    },
    { additionalProperties: false },
  );
}
export const throughSequenceBody = Type.Object(
  { throughSeq: sequence },
  { additionalProperties: false },
);
export const disconnectBody = Type.Object({ connectionVersion }, { additionalProperties: false });
export const blockParams = Type.Object({ peerId: objectId });
export const chatEventsSchema = { hide: true };
