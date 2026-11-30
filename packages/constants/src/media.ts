export const mediaKinds = Object.freeze(["profile", "gallery", "selfie"] as const);
export const imageContentTypes = Object.freeze(["image/jpeg", "image/png", "image/webp"] as const);
export const uploadValidationRejections = Object.freeze([
  "INVALID_IMAGE",
  "UNSUPPORTED_IMAGE",
  "IMAGE_TOO_LARGE",
] as const);
export const uploadRejectionReasons = Object.freeze([
  ...uploadValidationRejections,
  "MEDIA_UNAVAILABLE",
] as const);

export const mediaConstants = Object.freeze({
  mediaKinds,
  imageContentTypes,
  uploadValidationRejections,
  uploadRejectionReasons,
  maxImageBytes: 8 * 1024 * 1024,
  maxImageInputPixels: 25_000_000,
});

export type MediaKind = (typeof mediaKinds)[number];
export type ImageContentType = (typeof imageContentTypes)[number];
export type UploadValidationRejection = (typeof uploadValidationRejections)[number];
export type UploadRejectionReason = (typeof uploadRejectionReasons)[number];
