import fp from "fastify-plugin";

const staffRoles = Object.freeze(["staff", "admin"] as const);
const reviewStates = Object.freeze(["pending", "changes_requested", "approved"] as const);
const unrestrictedMemberStates = Object.freeze(["active", ...reviewStates] as const);
const staffStates = Object.freeze(["under_review", "suspended", "banned"] as const);
const terminalMediaStates = Object.freeze([
  "attached",
  "failed",
  "expired",
  "cancelled",
  "delete_pending",
] as const);
const uploadValidationRejections = Object.freeze([
  "INVALID_IMAGE",
  "UNSUPPORTED_IMAGE",
  "IMAGE_TOO_LARGE",
] as const);

const constants = Object.freeze({
  account: Object.freeze({
    roles: Object.freeze(["member", ...staffRoles] as const),
    staffRoles,
    unrestrictedMemberStates,
    staffStates,
    accountStates: Object.freeze([
      ...unrestrictedMemberStates,
      "paused",
      "deactivated",
      ...staffStates,
    ] as const),
  }),
  profile: Object.freeze({
    genders: Object.freeze(["male", "female", "other"] as const),
    intentions: Object.freeze([
      "long_term",
      "short_term",
      "open_to_either",
      "figuring_it_out",
    ] as const),
    minAge: 18,
    maxAge: 100,
    ageTimeZone: "Asia/Kolkata",
    maxNameLength: 80,
    maxBioLength: 500,
    maxInterestLength: 40,
    maxInterests: 12,
    maxGalleryImages: 6,
  }),
  profileReview: Object.freeze({
    reviewStates,
    decisionStates: Object.freeze(["approved", "changes_requested"] as const),
    maxReasonLength: 500,
    defaultPageSize: 25,
  }),
  media: Object.freeze({
    mediaKinds: Object.freeze(["profile", "gallery", "selfie"] as const),
    imageContentTypes: Object.freeze(["image/jpeg", "image/png", "image/webp"] as const),
    terminalMediaStates,
    mediaStates: Object.freeze(["reserved", ...terminalMediaStates] as const),
    uploadValidationRejections,
    uploadRejectionReasons: Object.freeze([
      ...uploadValidationRejections,
      "MEDIA_UNAVAILABLE",
    ] as const),
    maxImageBytes: 8 * 1024 * 1024,
    maxImageInputPixels: 25_000_000,
    maxHeaderInspectionBytes: 65_536,
    maxUploadMetadataBytes: 2048,
    selfieDraftLifetime: 7 * 24 * 60 * 60 * 1000,
    mediaUploadPutLifetime: 10 * 60 * 1000,
    mediaUploadCompletionGrace: 2 * 60 * 1000,
    maxR2RequestTime: 30_000,
    cleanupInterval: 60_000,
    cleanupBatchSize: 100,
  }),
  chat: Object.freeze({
    connectionStates: Object.freeze(["unopened", "active", "disconnected", "blocked"] as const),
    inviteStates: Object.freeze(["pending", "accepted", "declined", "cancelled"] as const),
    maxChatMessageLength: 1_000,
    pageSize: 30,
    messagePageSize: 50,
    messageBodyLimitBytes: 8_192,
    socketMaxPayloadBytes: 1_024,
    socketHeartbeatIntervalMs: 30_000,
    socketMaxBufferedBytes: 16_384,
  }),
  chatReports: Object.freeze({
    statuses: Object.freeze(["open", "resolved"] as const),
    maxReasonLength: 500,
    pageSize: 20,
    bodyLimitBytes: 8_192,
  }),
  discovery: Object.freeze({ pageSize: 20 }),
  staff: Object.freeze({ pageSize: 30, maxEmailLength: 320 }),
  server: Object.freeze({ readinessTimeoutMs: 2_000 }),
});

export type Constants = typeof constants;
export type Role = (typeof constants.account.roles)[number];
export type AccountStatus = (typeof constants.account.accountStates)[number];
export type Gender = (typeof constants.profile.genders)[number];
export type MediaKind = (typeof constants.media.mediaKinds)[number];
export type ImageContentType = (typeof constants.media.imageContentTypes)[number];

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
