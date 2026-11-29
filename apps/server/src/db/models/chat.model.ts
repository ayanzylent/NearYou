import { type Model, model, Schema, type Types } from "mongoose";
import type { Constants } from "../../plugins/constants.plugin.js";

export function chatPairKey(firstId: string, secondId: string) {
  return [firstId, secondId].sort().join(":");
}

interface IChatParticipant {
  userId: string;
  clearedThroughSeq: number;
  readThroughSeq: number;
  lastIncomingSeq: number;
}

export interface IChatConversation {
  pairKey: string;
  participants: IChatParticipant[];
  state: Constants["chat"]["connectionStates"][number];
  blockedById?: string | null;
  pendingInviteId?: Types.ObjectId | null;
  connectionVersion: number;
  lastSeq: number;
  lastActivityAt: Date;
  firstOpenedAt?: Date | null;
}

const participantSchema = new Schema<IChatParticipant>(
  {
    userId: { type: String, required: true },
    clearedThroughSeq: { type: Number, required: true, default: 0 },
    readThroughSeq: { type: Number, required: true, default: 0 },
    lastIncomingSeq: { type: Number, required: true, default: 0 },
  },
  { _id: false },
);

export let ChatConversation: Model<IChatConversation>;

export function initializeChatConversationModel(
  connectionStates: Constants["chat"]["connectionStates"],
) {
  if (ChatConversation) return ChatConversation;

  const chatConversationSchema = new Schema<IChatConversation>(
    {
      pairKey: { type: String, required: true, unique: true },
      participants: {
        type: [participantSchema],
        required: true,
        validate: (entries: unknown[]) => entries.length === 2,
      },
      state: { type: String, enum: connectionStates, required: true },
      blockedById: String,
      pendingInviteId: Schema.Types.ObjectId,
      connectionVersion: { type: Number, required: true, default: 0 },
      lastSeq: { type: Number, required: true, default: 0 },
      lastActivityAt: { type: Date, required: true },
      firstOpenedAt: Date,
    },
    { collection: "chat_conversations", versionKey: false },
  );
  chatConversationSchema.index({ "participants.userId": 1, lastActivityAt: -1, _id: -1 });

  ChatConversation = model<IChatConversation>("ChatConversation", chatConversationSchema);
  return ChatConversation;
}

export interface IChatInvite {
  conversationId: Types.ObjectId;
  senderId: string;
  recipientId: string;
  clientRequestId: string;
  status: Constants["chat"]["inviteStates"][number];
  createdAt: Date;
  decidedAt?: Date | null;
  acceptedConnectionVersion?: number | null;
}

export let ChatInvite: Model<IChatInvite>;

export function initializeChatInviteModel(inviteStates: Constants["chat"]["inviteStates"]) {
  if (ChatInvite) return ChatInvite;

  const chatInviteSchema = new Schema<IChatInvite>(
    {
      conversationId: { type: Schema.Types.ObjectId, required: true },
      senderId: { type: String, required: true },
      recipientId: { type: String, required: true },
      clientRequestId: { type: String, required: true },
      status: { type: String, enum: inviteStates, required: true },
      createdAt: { type: Date, required: true },
      decidedAt: Date,
      acceptedConnectionVersion: Number,
    },
    { collection: "chat_invitations", versionKey: false },
  );
  chatInviteSchema.index(
    { conversationId: 1 },
    { unique: true, partialFilterExpression: { status: "pending" } },
  );
  chatInviteSchema.index({ senderId: 1, clientRequestId: 1 }, { unique: true });
  chatInviteSchema.index({ senderId: 1, status: 1, createdAt: -1, _id: -1 });
  chatInviteSchema.index({ recipientId: 1, status: 1, createdAt: -1, _id: -1 });

  ChatInvite = model<IChatInvite>("ChatInvite", chatInviteSchema);
  return ChatInvite;
}

export interface IChatMessage {
  conversationId: Types.ObjectId;
  seq: number;
  senderId: string;
  clientMessageId: string;
  text: string;
  createdAt: Date;
}

const chatMessageSchema = new Schema<IChatMessage>(
  {
    conversationId: { type: Schema.Types.ObjectId, required: true },
    seq: { type: Number, required: true },
    senderId: { type: String, required: true },
    clientMessageId: { type: String, required: true },
    text: { type: String, required: true },
    createdAt: { type: Date, required: true },
  },
  { collection: "chat_messages", versionKey: false },
);
chatMessageSchema.index({ conversationId: 1, seq: 1 }, { unique: true });
chatMessageSchema.index({ conversationId: 1, senderId: 1, clientMessageId: 1 }, { unique: true });

export const ChatMessage = model("ChatMessage", chatMessageSchema);
