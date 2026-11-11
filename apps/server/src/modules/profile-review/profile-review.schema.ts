import { type Static, Type } from "@fastify/type-provider-typebox";
import { objectId } from "../../schemas/http.js";
import { datingDetails, reviewSummary } from "../../schemas/profile.js";

const queueItem = Type.Object({ review: reviewSummary, profileId: objectId });
export const queueResponse = Type.Object({
  items: Type.Array(queueItem),
  nextCursor: Type.Optional(objectId),
});
export const detailsResponse = Type.Object({
  review: reviewSummary,
  profileId: objectId,
  name: Type.Optional(Type.String()),
  ...datingDetails,
  profilePicture: Type.Optional(objectId),
  media: Type.Array(objectId),
  verificationSelfieId: Type.Optional(objectId),
});
export const decisionBody = Type.Object(
  {
    status: Type.Enum(["approved", "changes_requested"]),
    reason: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
  },
  { additionalProperties: false },
);
export const reviewMediaParams = Type.Object({ id: objectId, assetId: objectId });
export type ReviewDecision = Static<typeof decisionBody>;
