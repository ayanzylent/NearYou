import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { idParams } from "../../schemas/http.js";
import {
  chatAccess,
  createChatControllers,
  createChatEvents,
  getChatConversation,
  listChatConversations,
  listChatInvitations,
  listChatMessages,
} from "./chat.controller.js";
import {
  blockParams,
  chatEventsSchema,
  conversationListQuery,
  createInvitationBody,
  createSendMessageBody,
  disconnectBody,
  invitationListQuery,
  messageListQuery,
  throughSequenceBody,
} from "./chat.schema.js";

export function chatRoutes(
  app: FastifyInstance,
  revalidate: (request: FastifyRequest) => Promise<void>,
) {
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  const { chat } = app.constants;
  const { handleSocket, publish } = createChatEvents(revalidate, chat);
  const controller = createChatControllers(publish);

  router.get(
    "/events",
    { websocket: true, schema: chatEventsSchema, config: { requireOrigin: true } },
    handleSocket,
  );

  router.get("/access", chatAccess);

  router.get("/invitations", { schema: { querystring: invitationListQuery } }, listChatInvitations);
  router.post("/invitations", { schema: { body: createInvitationBody } }, controller.invite);

  for (const action of ["accept", "decline", "cancel"] as const) {
    router.post(
      `/invitations/:id/${action}`,
      { schema: { params: idParams } },
      controller.respondToInvitation(action),
    );
  }

  router.get(
    "/conversations",
    { schema: { querystring: conversationListQuery } },
    listChatConversations,
  );
  router.get("/conversations/:id", { schema: { params: idParams } }, getChatConversation);

  router.get(
    "/conversations/:id/messages",
    { schema: { params: idParams, querystring: messageListQuery } },
    listChatMessages,
  );
  router.post(
    "/conversations/:id/messages",
    {
      bodyLimit: chat.messageBodyLimitBytes,
      schema: { params: idParams, body: createSendMessageBody(chat.maxChatMessageLength) },
    },
    controller.sendMessage,
  );

  router.put(
    "/conversations/:id/read",
    { schema: { params: idParams, body: throughSequenceBody } },
    controller.markRead,
  );
  router.put(
    "/conversations/:id/clear",
    { schema: { params: idParams, body: throughSequenceBody } },
    controller.clearHistory,
  );
  router.post(
    "/conversations/:id/disconnect",
    { schema: { params: idParams, body: disconnectBody } },
    controller.disconnect,
  );

  router.put("/blocks/:peerId", { schema: { params: blockParams } }, controller.block);
}
