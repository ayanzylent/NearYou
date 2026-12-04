import type { Static } from "@fastify/type-provider-typebox";
import type { WebSocket } from "@fastify/websocket";
import type { FastifyRequest } from "fastify";
import { ApiError, ok } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { Constants } from "../../plugins/constants.plugin.js";
import type { idParams } from "../../schemas/http.js";
import type {
  blockParams,
  conversationListQuery,
  createInvitationBody,
  createSendMessageBody,
  disconnectBody,
  invitationListQuery,
  messageListQuery,
  throughSequenceBody,
} from "./chat.schema.js";
import {
  blockMember,
  clearHistory,
  createInvitation,
  disconnectConversation,
  getConversation,
  type InvitationAction,
  listConversations,
  listInvitations,
  listMessages,
  markRead,
  respondToInvitation,
  sendMessage,
} from "./chat.service.js";

type ConversationParams = Static<typeof idParams>;

export function chatAccess(request: FastifyRequest) {
  return ok({ userId: authenticatedUserId(request) });
}

export async function listChatInvitations(
  request: FastifyRequest<{ Querystring: Static<typeof invitationListQuery> }>,
) {
  const id = authenticatedUserId(request);
  const { direction, cursor } = request.query;
  return ok(
    await listInvitations(
      id,
      direction,
      request.server.constants,
      request.server.mediaStore,
      cursor,
    ),
  );
}

export async function listChatConversations(
  request: FastifyRequest<{ Querystring: Static<typeof conversationListQuery> }>,
) {
  const id = authenticatedUserId(request);
  return ok(
    await listConversations(
      id,
      request.server.constants,
      request.server.mediaStore,
      request.query.cursor,
    ),
  );
}

export async function getChatConversation(request: FastifyRequest<{ Params: ConversationParams }>) {
  const id = authenticatedUserId(request);
  return ok(
    await getConversation(
      id,
      request.params.id,
      request.server.constants.profile,
      request.server.mediaStore,
    ),
  );
}

export async function listChatMessages(
  request: FastifyRequest<{
    Params: ConversationParams;
    Querystring: Static<typeof messageListQuery>;
  }>,
) {
  const id = authenticatedUserId(request);
  const { beforeSeq, afterSeq } = request.query;
  if (beforeSeq !== undefined && afterSeq !== undefined) {
    throw new ApiError(400, "INVALID_CURSOR");
  }
  const before = beforeSeq === undefined ? undefined : Number(beforeSeq);
  const after = afterSeq === undefined ? undefined : Number(afterSeq);
  if (
    (before !== undefined && !Number.isSafeInteger(before)) ||
    (after !== undefined && !Number.isSafeInteger(after))
  ) {
    throw new ApiError(400, "INVALID_CURSOR");
  }
  const { messagePageSize } = request.server.constants.chat;
  return ok(
    await listMessages(
      id,
      request.params.id,
      { beforeSeq: before, afterSeq: after },
      messagePageSize,
    ),
  );
}

export function createChatControllers(publish: (userIds: readonly string[]) => void) {
  function committed<T>(result: { data: T; notify: readonly string[] }) {
    publish(result.notify);
    return ok(result.data);
  }

  return {
    async invite(request: FastifyRequest<{ Body: Static<typeof createInvitationBody> }>) {
      const id = authenticatedUserId(request);
      return committed(await createInvitation(id, request.body, request.server.constants.profile));
    },
    respondToInvitation(action: InvitationAction) {
      return async (request: FastifyRequest<{ Params: ConversationParams }>) => {
        const id = authenticatedUserId(request);
        return committed(
          await respondToInvitation(
            id,
            request.params.id,
            action,
            request.server.constants.profile,
          ),
        );
      };
    },
    async sendMessage(
      request: FastifyRequest<{
        Params: ConversationParams;
        Body: Static<ReturnType<typeof createSendMessageBody>>;
      }>,
    ) {
      const id = authenticatedUserId(request);
      return committed(
        await sendMessage(id, request.params.id, request.body, request.server.constants),
      );
    },
    async markRead(
      request: FastifyRequest<{
        Params: ConversationParams;
        Body: Static<typeof throughSequenceBody>;
      }>,
    ) {
      const id = authenticatedUserId(request);
      return committed(await markRead(id, request.params.id, request.body.throughSeq));
    },
    async clearHistory(
      request: FastifyRequest<{
        Params: ConversationParams;
        Body: Static<typeof throughSequenceBody>;
      }>,
    ) {
      const id = authenticatedUserId(request);
      return committed(await clearHistory(id, request.params.id, request.body.throughSeq));
    },
    async disconnect(
      request: FastifyRequest<{ Params: ConversationParams; Body: Static<typeof disconnectBody> }>,
    ) {
      const id = authenticatedUserId(request);
      return committed(
        await disconnectConversation(id, request.params.id, request.body.connectionVersion),
      );
    },
    async block(request: FastifyRequest<{ Params: Static<typeof blockParams> }>) {
      const id = authenticatedUserId(request);
      return committed(
        await blockMember(id, request.params.peerId, request.server.constants.profile),
      );
    },
  };
}

export function createChatEvents(
  revalidate: (request: FastifyRequest) => Promise<void>,
  { socketHeartbeatIntervalMs, socketMaxBufferedBytes }: Constants["chat"],
) {
  const socketsByUser = new Map<string, Set<WebSocket>>();

  function handleSocket(socket: WebSocket, request: FastifyRequest) {
    const userId = authenticatedUserId(request);
    const sockets = socketsByUser.get(userId) ?? new Set<WebSocket>();
    socketsByUser.set(userId, sockets);
    sockets.add(socket);

    let receivedPong = true;
    let validating = false;
    socket.on("pong", () => {
      receivedPong = true;
    });
    socket.on("message", () => socket.close(1008));
    socket.on("error", () => socket.terminate());
    const heartbeat = setInterval(() => {
      if (!receivedPong) {
        socket.terminate();
        return;
      }
      if (socket.readyState !== socket.OPEN) return;
      receivedPong = false;
      socket.ping();
      if (validating) return;
      validating = true;
      void revalidate(request)
        .then(() => {
          if (authenticatedUserId(request) !== userId) socket.close(1008);
        })
        .catch((error: unknown) => {
          if (!(error instanceof ApiError) || error.statusCode >= 500) {
            const code = error instanceof ApiError ? error.code : "INTERNAL_ERROR";
            request.log.error(
              { err: error, code, route: request.routeOptions.url },
              "Chat session revalidation failed",
            );
          }
          socket.close(1008);
        })
        .finally(() => {
          validating = false;
        });
    }, socketHeartbeatIntervalMs).unref();

    socket.once("close", () => {
      clearInterval(heartbeat);
      sockets.delete(socket);
      if (sockets.size === 0) socketsByUser.delete(userId);
    });
  }

  function publish(userIds: readonly string[]) {
    for (const userId of new Set(userIds)) {
      for (const socket of socketsByUser.get(userId) ?? []) {
        if (socket.readyState === socket.OPEN && socket.bufferedAmount < socketMaxBufferedBytes) {
          socket.send("chat.updated", (error) => {
            if (error) socket.terminate();
          });
        }
      }
    }
  }

  return { handleSocket, publish };
}
