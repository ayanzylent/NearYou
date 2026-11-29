import { type Static, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { objectId } from "../../schemas/http.js";
import { createDatingDetails, createReviewSummary } from "../../schemas/profile.js";

export function createProfileReviewSchemas({
  profile,
  profileReview,
}: Pick<Constants, "profile" | "profileReview">) {
  const reviewSummary = createReviewSummary(profileReview);
  const queueItem = Type.Object({ review: reviewSummary, profileId: objectId });
  const queueResponse = Type.Object({
    items: Type.Array(queueItem),
    nextCursor: Type.Optional(objectId),
  });
  const detailsResponse = Type.Object({
    review: reviewSummary,
    profileId: objectId,
    name: Type.Optional(Type.String()),
    ...createDatingDetails(profile),
    profilePicture: Type.Optional(objectId),
    media: Type.Array(objectId),
    verificationSelfieId: Type.Optional(objectId),
  });
  const decisionBody = Type.Object(
    {
      status: Type.Enum(profileReview.decisionStates),
      reason: Type.Optional(
        Type.String({ minLength: 1, maxLength: profileReview.maxReasonLength }),
      ),
    },
    { additionalProperties: false },
  );
  return { queueResponse, detailsResponse, decisionBody, reviewSummary };
}

export const reviewMediaParams = Type.Object({ id: objectId, assetId: objectId });
export type ReviewDecision = Static<ReturnType<typeof createProfileReviewSchemas>["decisionBody"]>;
