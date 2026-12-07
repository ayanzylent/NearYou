import {
  type AccountStatus,
  type Gender,
  type ImageContentType,
  type Interest,
  type MediaKind,
  type Role,
  sharedConstants,
} from "@nearyou/constants";
import fp from "fastify-plugin";

const terminalMediaStates = Object.freeze([
  "attached",
  "failed",
  "expired",
  "cancelled",
  "delete_pending",
] as const);

const constants = Object.freeze({
  app: sharedConstants.app,
  account: sharedConstants.account,
  profile: sharedConstants.profile,
  onboarding: sharedConstants.onboarding,
  profileReview: Object.freeze({
    ...sharedConstants.profileReview,
    defaultPageSize: 25,
  }),
  media: Object.freeze({
    ...sharedConstants.media,
    terminalMediaStates,
    mediaStates: Object.freeze(["reserved", "ready", ...terminalMediaStates] as const),
    uploadMemberStates: Object.freeze(["active", "changes_requested", "approved"] as const),
    maxHeaderInspectionBytes: 65_536,
    maxUploadMetadataBytes: 8_192,
    maxBatchUploadCount: 10,
    maxActiveUnattachedUploads: 20,
    stagedUploadLifetime: 24 * 60 * 60 * 1000,
    selfieDraftLifetime: 7 * 24 * 60 * 60 * 1000,
    mediaUploadPutLifetime: 10 * 60 * 1000,
    mediaUploadCompletionGrace: 2 * 60 * 1000,
    mediaGetUrlLifetime: 15 * 60 * 1000,
    mediaGetUrlBucket: 5 * 60 * 1000,
    selfieGetUrlLifetime: 10 * 60 * 1000,
    selfieGetUrlBucket: 5 * 60 * 1000,
    maxR2RequestTime: 30_000,
    cleanupInterval: 60_000,
    cleanupBatchSize: 100,
  }),
  chat: Object.freeze({
    ...sharedConstants.chat,
    connectionStates: Object.freeze([
      "unopened",
      ...sharedConstants.chat.connectionStates,
    ] as const),
    pageSize: 30,
    messagePageSize: 50,
    messageBodyLimitBytes: 8_192,
    socketMaxPayloadBytes: 1_024,
    socketHeartbeatIntervalMs: 30_000,
    socketMaxBufferedBytes: 16_384,
  }),
  chatReports: Object.freeze({
    ...sharedConstants.chatReports,
    pageSize: 20,
    bodyLimitBytes: 8_192,
  }),
  discovery: Object.freeze({ pageSize: 20 }),
  staff: Object.freeze({
    ...sharedConstants.staff,
    pageSize: 30,
  }),
  accountModeration: Object.freeze({
    pageSize: 25,
  }),
  server: Object.freeze({ readinessTimeoutMs: 2_000 }),
});

export type Constants = typeof constants;
export type { AccountStatus, Gender, ImageContentType, Interest, MediaKind, Role };

declare module "fastify" {
  interface FastifyInstance {
    readonly constants: Constants;
  }
}

export const constantsPlugin = fp(
  async function constantsPlugin(app) {
    app.decorate("constants", constants);
  },
  { name: "constants" },
);
