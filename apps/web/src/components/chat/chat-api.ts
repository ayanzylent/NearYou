import {
  type ChatConnectionState,
  type ChatInviteState,
  displayTimeZone,
  type Gender,
  type Intention,
  type Interest,
} from "@nearyou/constants";
import { ApiError, approvedMemberApi, membershipChanged } from "@/lib/member-api";

const prefix = "chat/";

export { approvedMemberApi, membershipChanged };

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
export type CandidatePhoto = { url: string; expiresAt: string };
export type Candidate = Peer & {
  age: number;
  bio?: string;
  gender?: Gender;
  relationshipIntention?: Intention;
  interests?: Interest[];
  photos?: CandidatePhoto[];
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
