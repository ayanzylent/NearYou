import { type Static, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { isoDate, mediaViewSchema, objectId } from "../../schemas/http.js";

export function createReserveUploadsBody(media: Constants["media"]) {
  const uploadDescriptor = Type.Object(
    {
      requestId: Type.String({ format: "uuid" }),
      kind: Type.Enum(media.mediaKinds),
      contentType: Type.Enum(media.imageContentTypes),
      sizeBytes: Type.Integer({ minimum: 1 }),
    },
    { additionalProperties: false },
  );
  return Type.Object(
    {
      uploads: Type.Array(uploadDescriptor, {
        minItems: 1,
        maxItems: media.maxBatchUploadCount,
      }),
    },
    { additionalProperties: false },
  );
}

export type ReserveUploadsInput = Static<ReturnType<typeof createReserveUploadsBody>>;

export const reserveUploadsResponse = Type.Object({
  uploads: Type.Array(
    Type.Object({
      requestId: Type.String({ format: "uuid" }),
      uploadId: objectId,
      putUrl: Type.String(),
      headers: Type.Record(Type.String(), Type.String()),
      uploadExpiredAt: isoDate,
    }),
  ),
});

export function createCompleteUploadsBody(media: Constants["media"]) {
  return Type.Object(
    {
      uploadIds: Type.Array(objectId, {
        minItems: 1,
        maxItems: media.maxBatchUploadCount,
        uniqueItems: true,
      }),
    },
    { additionalProperties: false },
  );
}

export type CompleteUploadsInput = Static<ReturnType<typeof createCompleteUploadsBody>>;

export function createCompleteUploadsResponse(media: Constants["media"]) {
  const completedItem = Type.Object({
    uploadId: objectId,
    kind: Type.Enum(media.mediaKinds),
    state: Type.Union([Type.Literal("ready"), Type.Literal("attached")]),
    view: mediaViewSchema,
  });
  const failedItem = Type.Object({
    uploadId: objectId,
    kind: Type.Enum(media.mediaKinds),
    state: Type.Literal("failed"),
    code: Type.String(),
  });
  return Type.Object({
    items: Type.Array(Type.Union([completedItem, failedItem])),
  });
}
