import fp from "fastify-plugin";

const staffRoles = Object.freeze(["staff", "admin"] as const);
const reviewStates = Object.freeze(["pending", "changes_requested", "approved"] as const);
const unrestrictedMemberStates = Object.freeze(["active", ...reviewStates] as const);
const staffStates = Object.freeze(["under_review", "suspended", "banned"] as const);
const terminalMediaUploadStates = Object.freeze([
  "attached",
  "failed",
  "expired",
  "cancelled",
] as const);
const uploadValidationFailures = Object.freeze([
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
    mediaKinds: Object.freeze(["profile_photo", "verification_selfie"] as const),
    mediaStates: Object.freeze(["uploading", "attached", "delete_pending", "deleted"] as const),
    uploadSlots: Object.freeze(["profile-picture", "gallery", "verification-selfie"] as const),
    imageContentTypes: Object.freeze(["image/jpeg", "image/png", "image/webp"] as const),
    imageExtensions: Object.freeze({
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    } as const),
    terminalMediaUploadStates,
    uploadStates: Object.freeze(["reserved", ...terminalMediaUploadStates] as const),
    uploadValidationFailures,
    uploadFailures: Object.freeze([...uploadValidationFailures, "MEDIA_UNAVAILABLE"] as const),
    maxImageBytes: 8 * 1024 * 1024,
    maxImageInputPixels: 25_000_000,
    maxHeaderInspectionBytes: 65_536,
    maxUploadMetadataBytes: 2048,
    selfieDraftLifetime: 7 * 24 * 60 * 60 * 1000,
    mediaUploadPutLifetime: 10 * 60 * 1000,
    mediaUploadLifetime: 30 * 60 * 1000,
    mediaUploadRateWindow: 15 * 60 * 1000,
    mediaUploadRateLimit: 24,
    maxR2RequestTime: 30_000,
    cleanupInterval: 60_000,
    cleanupBatchSize: 100,
    reservationRetention: 24 * 60 * 60_000,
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
export type UploadSlot = (typeof constants.media.uploadSlots)[number];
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
