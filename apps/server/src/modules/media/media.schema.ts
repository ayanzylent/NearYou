import { type Static, type TSchema, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { isoDate, objectId } from "../../schemas/http.js";

export const ownerImageParams = Type.Object({ media: objectId });
export const uploadIdParams = Type.Object({ uploadId: objectId });
export function createReserveUploadBody(media: Constants["media"]) {
  return Type.Object(
    {
      requestId: Type.String({ format: "uuid" }),
      slot: Type.Enum(media.uploadSlots),
      replace: Type.Optional(objectId),
      contentType: Type.Enum(media.imageContentTypes),
      sizeBytes: Type.Integer({ minimum: 1 }),
    },
    { additionalProperties: false },
  );
}
export type ReserveUploadInput = Static<ReturnType<typeof createReserveUploadBody>>;
export const completeUploadBody = Type.Object({}, { additionalProperties: false });
export const uploadReservation = Type.Object({
  uploadId: objectId,
  putUrl: Type.String(),
  headers: Type.Record(Type.String(), Type.String()),
  putExpiresAt: isoDate,
  completeBy: isoDate,
});
export function createUploadAttachment<T extends TSchema>(snapshot: T) {
  return Type.Object({
    state: Type.Literal("attached"),
    assetId: objectId,
    committedRevision: Type.Integer(),
    snapshot,
  });
}
