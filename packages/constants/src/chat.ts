export const chatConnectionStates = Object.freeze(["active", "disconnected", "blocked"] as const);
export const inviteStates = Object.freeze([
  "pending",
  "accepted",
  "declined",
  "cancelled",
] as const);
export const chatReportStatuses = Object.freeze(["open", "resolved"] as const);

export const chatConstants = Object.freeze({
  connectionStates: chatConnectionStates,
  inviteStates,
  maxChatMessageLength: 1_000,
});

export const chatReportsConstants = Object.freeze({
  statuses: chatReportStatuses,
  maxReasonLength: 500,
});

export type ChatConnectionState = (typeof chatConnectionStates)[number];
export type ChatInviteState = (typeof inviteStates)[number];
export type ChatReportStatus = (typeof chatReportStatuses)[number];
