import { type ChatConnectionState, type ChatInviteState, displayTimeZone } from "@dating/constants";
import { ApiError, memberApi } from "@/lib/member-api";

const prefix = "chat/";

export type Peer = { id: string; name: string; photoUrl?: string; photoExpiresAt?: string };
export type Conversation = {
  id: string;
  peer: Peer;
  state: ChatConnectionState;
  canSend: boolean;
  connectionVersion: number;
  lastSeq: number;
  clearedThroughSeq: number;
  unread: boolean;
  pendingRequest?: "incoming" | "outgoing";
  preview?: { text: string; createdAt: string };
};

export type Message = { id: string; seq: number; text: string; mine: boolean; createdAt: string };
export type MessagePage = { items: Message[]; hasMore: boolean; clearedThroughSeq: number };
export type SentMessage = Pick<Message, "id" | "seq" | "createdAt">;

export type Page<T> = { items: T[]; nextCursor?: string | null };
export type Candidate = Peer & {
  age: number;
  bio?: string;
  relation: "available" | "incoming" | "outgoing" | "active";
  invitationId?: string;
  conversationId?: string;
};
export type Invitation = {
  id: string;
  status: ChatInviteState;
  peer: Peer;
  createdAt: string;
  conversationId?: string | null;
};
export type InvitationResult = Pick<Invitation, "id" | "status" | "conversationId">;

export const membershipChanged = "dating:membership-changed";

export function approvedMemberApi<T>(path: string, options?: RequestInit): Promise<T> {
  return memberApi<T>(path, options).catch((error: unknown) => {
    if (
      error instanceof ApiError &&
      (error.status === 401 ||
        ["ACCOUNT_RESTRICTED", "PROFILE_APPROVAL_REQUIRED"].includes(error.code))
    ) {
      window.dispatchEvent(new Event(membershipChanged));
    }
    throw error;
  });
}

export function chatApi<T>(path: string, options?: RequestInit): Promise<T> {
  return approvedMemberApi<T>(`${prefix}${path}`, options);
}

export function requestError(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback;
  if (error.status === 429) return "Too many requests. Please try again shortly.";
  if (error.status === 409) return "This connection has changed. Refresh and try again.";
  if (error.status === 404) return "This is no longer available.";
  return fallback;
}

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: displayTimeZone,
});
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: displayTimeZone,
});

export const chatTime = (timestamp: string) => timeFormat.format(new Date(timestamp));
export const chatDate = (timestamp: string) => dateFormat.format(new Date(timestamp));
