import mongoose, { type ClientSession, Types } from "mongoose";
import {
  ChatConversation,
  ChatInvite,
  ChatMessage,
  chatPairKey,
  type IChatConversation,
  type IChatInvite,
  type IChatMessage,
} from "../../db/models/chat.model.js";
import { Users } from "../../db/models/user.model.js";
import { clock } from "../../lib/clock.js";
import { ApiError } from "../../lib/http.js";
import type { Constants } from "../../plugins/constants.plugin.js";
import {
  loadChatMemberSummaries,
  loadChatMemberSummary,
  matchesDiscoverPreferences,
  type PeerSummary,
  requireChatPeer,
} from "../../lib/member-eligibility.js";
import type { MediaStore } from "../../lib/storage.js";

type Stored<Schema> = Schema & { _id: Types.ObjectId };
type Conversation = Stored<IChatConversation>;
type Invitation = Stored<IChatInvite>;
type Message = Stored<IChatMessage>;

function conversationMembers(conversation: Conversation, actorId: string) {
  const own = conversation.participants.find(({ userId }) => userId === actorId);
  const peer = conversation.participants.find(({ userId }) => userId !== actorId);
  if (!own || !peer) throw new ApiError(404, "CONVERSATION_NOT_FOUND");
  return { own, peer };
}

export async function loadConversationForParticipant(
  actorId: string,
  conversationId: string,
  session?: ClientSession,
): Promise<Conversation> {
  if (!Types.ObjectId.isValid(conversationId)) {
    throw new ApiError(404, "CONVERSATION_NOT_FOUND");
  }
  const conversation = await ChatConversation.findOne(
    { _id: conversationId, "participants.userId": actorId, firstOpenedAt: { $exists: true } },
    null,
    { session },
  ).lean();
  if (!conversation) throw new ApiError(404, "CONVERSATION_NOT_FOUND");
  return conversation;
}

async function loadOrCreatePair(
  actorId: string,
  peerId: string,
  session: ClientSession,
): Promise<Conversation> {
  const pairKey = chatPairKey(actorId, peerId);
  const pair = await ChatConversation.findOneAndUpdate(
    { pairKey },
    {
      $setOnInsert: {
        pairKey,
        participants: [actorId, peerId].sort().map((userId) => ({ userId })),
        state: "unopened",
        lastActivityAt: clock.now(),
      },
    },
    { upsert: true, returnDocument: "after", session },
  ).lean();
  if (!pair) throw new Error("Pair upsert returned no conversation");
  return pair;
}

async function lockEligiblePair(
  actorId: string,
  peerId: string,
  profile: Constants["profile"],
  session: ClientSession,
) {
  for (const id of [actorId, peerId].sort()) {
    // This write conflicts with account restrictions and removals in another transaction.
    const { matchedCount } = await Users.updateOne(
      { _id: new Types.ObjectId(id), role: "member", status: "approved" },
      { $inc: { chatMutationVersion: 1 } },
      { session },
    );
    if (!matchedCount) throw new ApiError(404, "MEMBER_UNAVAILABLE");
  }
  const actor = await requireChatPeer(actorId, profile, session);
  const peer = await requireChatPeer(peerId, profile, session);
  return { actor, peer };
}

async function retryUniqueConflict<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (typeof error !== "object" || error === null || !("code" in error) || error.code !== 11000) {
      throw error;
    }
    return operation();
  }
}

type ActivityField = "createdAt" | "lastActivityAt";

function olderThan(cursor: string | undefined, field: ActivityField) {
  if (!cursor) return {};
  const [time, id, extra] = Buffer.from(cursor, "base64url").toString().split(":");
  const timestamp = Number(time);
  if (
    !time ||
    !/^\d+$/.test(time) ||
    !id ||
    extra !== undefined ||
    !Types.ObjectId.isValid(id) ||
    !Number.isFinite(new Date(timestamp).valueOf())
  ) {
    throw new ApiError(400, "INVALID_CURSOR");
  }
  const date = new Date(timestamp);
  return { $or: [{ [field]: { $lt: date } }, { [field]: date, _id: { $lt: id } }] };
}

function pageCursor(date: Date, id: Types.ObjectId) {
  return Buffer.from(`${date.valueOf()}:${id.toHexString()}`).toString("base64url");
}

function presentMessageReceipt(message: Message) {
  return {
    id: message._id.toHexString(),
    seq: message.seq,
    createdAt: message.createdAt.toISOString(),
  };
}

async function presentConversation(
  actorId: string,
  conversation: Conversation,
  summary: PeerSummary,
) {
  const { own } = conversationMembers(conversation, actorId);
  const { connectionVersion, lastSeq, state } = conversation;
  const { clearedThroughSeq, readThroughSeq } = own;
  const latest =
    lastSeq > clearedThroughSeq
      ? await ChatMessage.findOne({
          conversationId: conversation._id,
          seq: lastSeq,
        }).lean()
      : null;
  return {
    id: conversation._id.toHexString(),
    peer: state === "blocked" ? { id: summary.id, name: summary.name } : summary,
    state: state === "unopened" ? ("disconnected" as const) : state,
    canSend: state === "active" && summary.age !== undefined,
    connectionVersion,
    lastSeq,
    clearedThroughSeq,
    unread: own.lastIncomingSeq > Math.max(readThroughSeq, clearedThroughSeq),
    preview: latest ? { text: latest.text, createdAt: latest.createdAt.toISOString() } : undefined,
  };
}

export async function listConversations(
  actorId: string,
  { chat, profile }: Pick<Constants, "chat" | "profile">,
  storage: MediaStore,
  cursor?: string,
) {
  const { pageSize } = chat;
  const conversations = await ChatConversation.find({
    "participants.userId": actorId,
    firstOpenedAt: { $exists: true },
    ...olderThan(cursor, "lastActivityAt"),
  })
    .sort({ lastActivityAt: -1, _id: -1 })
    .limit(pageSize + 1)
    .lean();
  const page = conversations.slice(0, pageSize);
  const anchor = conversations.length > pageSize ? page.at(-1) : undefined;
  const peerIds = page.map((conversation) => conversationMembers(conversation, actorId).peer.userId);
  const summaries = await loadChatMemberSummaries(peerIds, profile, storage);
  return {
    items: await Promise.all(
      page.map((conversation) => {
        const peerId = conversationMembers(conversation, actorId).peer.userId;
        const summary = summaries.get(peerId) ?? { id: peerId, name: "Deleted member" };
        return presentConversation(actorId, conversation, summary);
      }),
    ),
    nextCursor: anchor && pageCursor(anchor.lastActivityAt, anchor._id),
  };
}

export async function getConversation(
  actorId: string,
  conversationId: string,
  profile: Constants["profile"],
  storage: MediaStore,
) {
  const conversation = await loadConversationForParticipant(actorId, conversationId);
  const { peer } = conversationMembers(conversation, actorId);
  const [peerSummary, pendingInvite] = await Promise.all([
    loadChatMemberSummary(peer.userId, profile, storage),
    conversation.pendingInviteId
      ? ChatInvite.findOne(
          { _id: conversation.pendingInviteId, status: "pending" },
          { senderId: 1 },
        ).lean()
      : null,
  ]);
  const summary = await presentConversation(actorId, conversation, peerSummary);
  const pendingRequest =
    pendingInvite && (pendingInvite.senderId === actorId ? "outgoing" : "incoming");
  return { ...summary, pendingRequest: pendingRequest || undefined };
}

export async function listMessages(
  actorId: string,
  conversationId: string,
  cursor: { beforeSeq?: number; afterSeq?: number },
  messagePageSize: number,
) {
  const { beforeSeq, afterSeq } = cursor;
  if (beforeSeq !== undefined && afterSeq !== undefined) throw new ApiError(400, "INVALID_CURSOR");
  const conversation = await loadConversationForParticipant(actorId, conversationId);
  const { clearedThroughSeq } = conversationMembers(conversation, actorId).own;
  const messages = await ChatMessage.find({
    conversationId: conversation._id,
    seq: {
      $gt: Math.max(clearedThroughSeq, afterSeq ?? 0),
      $lte: conversation.lastSeq,
      ...(beforeSeq !== undefined && { $lt: beforeSeq }),
    },
  })
    .sort({ seq: afterSeq !== undefined ? 1 : -1 })
    .limit(messagePageSize + 1)
    .lean();
  const page = messages.slice(0, messagePageSize);
  if (afterSeq === undefined) page.reverse();
  return {
    items: page.map((message) => ({
      ...presentMessageReceipt(message),
      text: message.text,
      mine: message.senderId === actorId,
    })),
    hasMore: messages.length > messagePageSize,
    clearedThroughSeq,
  };
}

export function sendMessage(
  actorId: string,
  conversationId: string,
  input: { connectionVersion: number; clientMessageId: string; text: string },
  { chat, profile }: Pick<Constants, "chat" | "profile">,
) {
  const text = input.text.trim();
  if (!text || text.length > chat.maxChatMessageLength) {
    throw new ApiError(422, "INVALID_MESSAGE_TEXT");
  }
  return mongoose.connection.transaction(async (session) => {
    const conversation = await loadConversationForParticipant(actorId, conversationId, session);
    const clientMessageId = input.clientMessageId.toLowerCase();
    const previous = await ChatMessage.findOne(
      { conversationId: conversation._id, senderId: actorId, clientMessageId },
      null,
      { session },
    ).lean();
    if (previous) {
      if (previous.text !== text) throw new ApiError(409, "MESSAGE_REQUEST_CONFLICT");
      return { data: presentMessageReceipt(previous), notify: [] };
    }
    if (
      conversation.state !== "active" ||
      conversation.connectionVersion !== input.connectionVersion
    ) {
      throw new ApiError(409, "CONVERSATION_CLOSED");
    }
    const { peer } = conversationMembers(conversation, actorId);
    await lockEligiblePair(actorId, peer.userId, profile, session);
    const seq = conversation.lastSeq + 1;
    const createdAt = clock.now();
    const message = new ChatMessage({
      conversationId: conversation._id,
      senderId: actorId,
      clientMessageId,
      seq,
      text,
      createdAt,
    });
    await ChatConversation.updateOne(
      { _id: conversation._id, "participants.userId": peer.userId },
      { $set: { lastSeq: seq, lastActivityAt: createdAt, "participants.$.lastIncomingSeq": seq } },
      { session },
    );
    await message.save({ session });
    return { data: presentMessageReceipt(message), notify: [actorId, peer.userId] };
  });
}

export function clearHistory(actorId: string, conversationId: string, throughSeq: number) {
  return updateWatermark(actorId, conversationId, throughSeq, "clear");
}

export function markRead(actorId: string, conversationId: string, throughSeq: number) {
  return updateWatermark(actorId, conversationId, throughSeq, "read");
}

async function updateWatermark(
  actorId: string,
  conversationId: string,
  throughSeq: number,
  action: "clear",
): Promise<{ data: { clearedThroughSeq: number }; notify: string[] }>;
async function updateWatermark(
  actorId: string,
  conversationId: string,
  throughSeq: number,
  action: "read",
): Promise<{ data: { readThroughSeq: number }; notify: string[] }>;
async function updateWatermark(
  actorId: string,
  conversationId: string,
  throughSeq: number,
  action: "clear" | "read",
) {
  const conversation = await loadConversationForParticipant(actorId, conversationId);
  if (!Number.isSafeInteger(throughSeq) || throughSeq < 0 || throughSeq > conversation.lastSeq) {
    throw new ApiError(400, "INVALID_SEQUENCE");
  }
  const own = conversationMembers(conversation, actorId).own;
  const field = action === "clear" ? "clearedThroughSeq" : "readThroughSeq";
  const maximum = {
    "participants.$.readThroughSeq": throughSeq,
    ...(action === "clear" && { "participants.$.clearedThroughSeq": throughSeq }),
  };
  const updated = await ChatConversation.findOneAndUpdate(
    { _id: conversation._id, "participants.userId": actorId },
    { $max: maximum },
    { returnDocument: "after" },
  ).lean();
  if (!updated) throw new ApiError(404, "CONVERSATION_NOT_FOUND");
  const member = conversationMembers(updated, actorId).own;
  return { data: { [field]: member[field] }, notify: member[field] > own[field] ? [actorId] : [] };
}

export type InvitationAction = "accept" | "decline" | "cancel";
const invitationDecisions = {
  accept: "accepted",
  decline: "declined",
  cancel: "cancelled",
} as const;

function presentInvite(invite: Invitation) {
  return {
    id: invite._id.toHexString(),
    status: invite.status,
    conversationId: invite.conversationId.toHexString(),
    connectionVersion: invite.acceptedConnectionVersion ?? undefined,
  };
}

export async function listInvitations(
  actorId: string,
  direction: "incoming" | "outgoing",
  { chat, profile }: Pick<Constants, "chat" | "profile">,
  storage: MediaStore,
  cursor?: string,
) {
  const { pageSize } = chat;
  const memberField = direction === "incoming" ? "recipientId" : "senderId";
  const invites = await ChatInvite.find({
    [memberField]: actorId,
    status: "pending",
    ...olderThan(cursor, "createdAt"),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(pageSize + 1)
    .lean();
  const page = invites.slice(0, pageSize);
  const anchor = invites.length > pageSize ? page.at(-1) : undefined;
  const peerIds = page.map((invite) =>
    direction === "incoming" ? invite.senderId : invite.recipientId,
  );
  const summaries = await loadChatMemberSummaries(peerIds, profile, storage);
  return {
    items: page.map((invite) => {
      const peerId = direction === "incoming" ? invite.senderId : invite.recipientId;
      return {
        ...presentInvite(invite),
        peer: summaries.get(peerId) ?? { id: peerId, name: "Deleted member" },
        createdAt: invite.createdAt.toISOString(),
      };
    }),
    nextCursor: anchor && pageCursor(anchor.createdAt, anchor._id),
  };
}

export function createInvitation(
  actorId: string,
  input: { recipientId: string; clientRequestId: string },
  profile: Constants["profile"],
) {
  const recipientId = input.recipientId.toLowerCase();
  if (actorId === recipientId) throw new ApiError(400, "SELF_INVITATION_FORBIDDEN");
  return retryUniqueConflict(() =>
    mongoose.connection.transaction(async (session) => {
      const clientRequestId = input.clientRequestId.toLowerCase();
      const previous = await ChatInvite.findOne({ senderId: actorId, clientRequestId }, null, {
        session,
      }).lean();
      if (previous) {
        if (previous.recipientId !== recipientId)
          throw new ApiError(409, "INVITE_REQUEST_CONFLICT");
        return { data: presentInvite(previous), notify: [] };
      }

      const { actor, peer } = await lockEligiblePair(actorId, recipientId, profile, session);
      const pair = await loadOrCreatePair(actorId, recipientId, session);
      if (pair.state === "blocked") throw new ApiError(404, "MEMBER_UNAVAILABLE");
      if (pair.state === "active") throw new ApiError(409, "CONVERSATION_ALREADY_ACTIVE");
      if (pair.pendingInviteId) {
        const pending = await ChatInvite.findOne(
          { _id: pair.pendingInviteId, recipientId: actorId, status: "pending" },
          null,
          { session },
        ).lean();
        if (pending) return { data: presentInvite(pending), notify: [] };
        throw new ApiError(409, "INVITATION_PENDING");
      }
      if (!pair.firstOpenedAt && !matchesDiscoverPreferences(actor, peer)) {
        throw new ApiError(404, "MEMBER_UNAVAILABLE");
      }

      const invite = new ChatInvite({
        conversationId: pair._id,
        senderId: actorId,
        recipientId,
        clientRequestId,
        status: "pending",
        createdAt: clock.now(),
      });
      await ChatConversation.updateOne(
        { _id: pair._id },
        { $set: { pendingInviteId: invite._id } },
        { session },
      );
      await invite.save({ session });
      return { data: presentInvite(invite), notify: [actorId, recipientId] };
    }),
  );
}

async function activateConversation(pair: Conversation, now: Date, session: ClientSession) {
  const connectionVersion = pair.connectionVersion + 1;
  await ChatConversation.updateOne(
    { _id: pair._id },
    {
      $set: {
        state: "active",
        connectionVersion,
        firstOpenedAt: pair.firstOpenedAt ?? now,
        lastActivityAt: now,
      },
      $unset: { pendingInviteId: 1 },
    },
    { session },
  );
  return connectionVersion;
}

export function respondToInvitation(
  actorId: string,
  inviteId: string,
  action: InvitationAction,
  profile: Constants["profile"],
) {
  return mongoose.connection.transaction(async (session) => {
    const memberField = action === "cancel" ? "senderId" : "recipientId";
    const invite = await ChatInvite.findOne({ _id: inviteId, [memberField]: actorId }, null, {
      session,
    }).lean();
    if (!invite) throw new ApiError(404, "INVITATION_NOT_FOUND");
    const status = invitationDecisions[action];
    if (invite.status === status) return { data: presentInvite(invite), notify: [] };
    if (invite.status !== "pending") throw new ApiError(409, "INVITATION_CLOSED");

    if (action === "accept") await lockEligiblePair(actorId, invite.senderId, profile, session);
    const pair = await ChatConversation.findOne(
      { _id: invite.conversationId, pendingInviteId: invite._id, state: { $ne: "blocked" } },
      null,
      { session },
    ).lean();
    if (!pair) throw new ApiError(409, "INVITATION_CLOSED");

    const now = clock.now();
    let acceptedConnectionVersion: number | undefined;
    if (action === "accept") {
      acceptedConnectionVersion = await activateConversation(pair, now, session);
    } else {
      await ChatConversation.updateOne(
        { _id: pair._id },
        { $unset: { pendingInviteId: 1 } },
        { session },
      );
    }
    await ChatInvite.updateOne(
      { _id: invite._id },
      { $set: { status, decidedAt: now, acceptedConnectionVersion } },
      { session },
    );
    return {
      data: presentInvite({ ...invite, status, acceptedConnectionVersion }),
      notify: [invite.senderId, invite.recipientId],
    };
  });
}

async function cancelPendingInvite(pair: Conversation, now: Date, session: ClientSession) {
  if (!pair.pendingInviteId) return;
  await ChatInvite.updateOne(
    { _id: pair.pendingInviteId, status: "pending" },
    { $set: { status: "cancelled", decidedAt: now } },
    { session },
  );
}

// A trusted match source must establish mutual consent before calling this service.
export function openConversationForPair(
  actorId: string,
  peerId: string,
  profile: Constants["profile"],
) {
  if (actorId === peerId) throw new ApiError(400, "SELF_INVITATION_FORBIDDEN");
  return retryUniqueConflict(() =>
    mongoose.connection.transaction(async (session) => {
      await lockEligiblePair(actorId, peerId, profile, session);
      const pair = await loadOrCreatePair(actorId, peerId, session);
      if (pair.state === "blocked") throw new ApiError(404, "MEMBER_UNAVAILABLE");
      const conversationId = pair._id.toHexString();
      if (pair.state === "active") {
        return { data: { conversationId, connectionVersion: pair.connectionVersion }, notify: [] };
      }
      const now = clock.now();
      await cancelPendingInvite(pair, now, session);
      const connectionVersion = await activateConversation(pair, now, session);
      return { data: { conversationId, connectionVersion }, notify: [actorId, peerId] };
    }),
  );
}

export function disconnectConversation(
  actorId: string,
  conversationId: string,
  connectionVersion: number,
) {
  return mongoose.connection.transaction(async (session) => {
    const pair = await loadConversationForParticipant(actorId, conversationId, session);
    if (pair.connectionVersion !== connectionVersion || pair.state === "blocked") {
      throw new ApiError(409, "CONVERSATION_CLOSED");
    }
    const data = { state: "disconnected" } as const;
    if (pair.state === "disconnected") return { data, notify: [] };
    await ChatConversation.updateOne(
      { _id: pair._id },
      { $set: { state: "disconnected" } },
      { session },
    );
    return { data, notify: [actorId, conversationMembers(pair, actorId).peer.userId] };
  });
}

export function blockMember(
  actorId: string,
  requestedPeerId: string,
  profile: Constants["profile"],
) {
  const peerId = requestedPeerId.toLowerCase();
  if (actorId === peerId) throw new ApiError(400, "SELF_BLOCK_FORBIDDEN");
  return retryUniqueConflict(() =>
    mongoose.connection.transaction(async (session) => {
      const existing = await ChatConversation.findOne(
        { pairKey: chatPairKey(actorId, peerId) },
        null,
        { session },
      ).lean();
      if (!existing) {
        const { actor, peer } = await lockEligiblePair(actorId, peerId, profile, session);
        if (!matchesDiscoverPreferences(actor, peer)) throw new ApiError(404, "MEMBER_UNAVAILABLE");
      }
      const pair = existing ?? (await loadOrCreatePair(actorId, peerId, session));
      const data = { blocked: true } as const;
      if (pair.state === "blocked") return { data, notify: [] };
      await cancelPendingInvite(pair, clock.now(), session);
      await ChatConversation.updateOne(
        { _id: pair._id },
        { $set: { state: "blocked", blockedById: actorId }, $unset: { pendingInviteId: 1 } },
        { session },
      );
      return { data, notify: [actorId, peerId] };
    }),
  );
}

export async function closeChatForRemovedAccount(
  userId: string,
  now: Date,
  session: ClientSession,
) {
  const membership = { "participants.userId": userId };
  await ChatConversation.updateMany(
    { ...membership, state: "active" },
    { $set: { state: "disconnected" } },
    { session },
  );
  await ChatConversation.updateMany(
    { ...membership, pendingInviteId: { $exists: true } },
    { $unset: { pendingInviteId: 1 } },
    { session },
  );
  await ChatInvite.updateMany(
    { status: "pending", $or: [{ senderId: userId }, { recipientId: userId }] },
    { $set: { status: "cancelled", decidedAt: now } },
    { session },
  );
}
