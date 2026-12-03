import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { authenticate } from "../../middleware/auth.middleware.js";
import { addAuthGuards, createAuthRevalidator } from "../../middleware/permissions.middleware.js";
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

const tags = ["Chat"];

export const chatRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, ["member"], ["approved"]);
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  const { chat } = app.constants;
  const revalidate = createAuthRevalidator(authenticate, ["member"], ["approved"]);
  const { handleSocket, publish } = createChatEvents(revalidate, chat);
  const controller = createChatControllers(publish);

  router.get(
    "/events",
    { websocket: true, schema: chatEventsSchema, config: { requireOrigin: true } },
    handleSocket,
  );

  router.get("/access", { schema: { tags } }, chatAccess);

  router.get(
    "/invitations",
    { schema: { tags, querystring: invitationListQuery } },
    listChatInvitations,
  );
  router.post("/invitations", { schema: { tags, body: createInvitationBody } }, controller.invite);

  for (const action of ["accept", "decline", "cancel"] as const) {
    router.post(
      `/invitations/:id/${action}`,
      { schema: { tags, params: idParams } },
      controller.respondToInvitation(action),
    );
  }

  router.get(
    "/conversations",
    { schema: { tags, querystring: conversationListQuery } },
    listChatConversations,
  );
  router.get("/conversations/:id", { schema: { tags, params: idParams } }, getChatConversation);

  router.get(
    "/conversations/:id/messages",
    { schema: { tags, params: idParams, querystring: messageListQuery } },
    listChatMessages,
  );
  router.post(
    "/conversations/:id/messages",
    {
      bodyLimit: chat.messageBodyLimitBytes,
      schema: { tags, params: idParams, body: createSendMessageBody(chat.maxChatMessageLength) },
    },
    controller.sendMessage,
  );

  router.put(
    "/conversations/:id/read",
    { schema: { tags, params: idParams, body: throughSequenceBody } },
    controller.markRead,
  );
  router.put(
    "/conversations/:id/clear",
    { schema: { tags, params: idParams, body: throughSequenceBody } },
    controller.clearHistory,
  );
  router.post(
    "/conversations/:id/disconnect",
    { schema: { tags, params: idParams, body: disconnectBody } },
    controller.disconnect,
  );

  router.put("/blocks/:peerId", { schema: { tags, params: blockParams } }, controller.block);
};
