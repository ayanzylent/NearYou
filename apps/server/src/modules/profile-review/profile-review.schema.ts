import { type Static, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { mediaViewSchema, objectId } from "../../schemas/http.js";
import { createDatingDetails, createReviewSummary } from "../../schemas/profile.js";

export function createProfileReviewSchemas({
  profile,
  profileReview,
}: Pick<Constants, "profile" | "profileReview">) {
  const reviewSummary = createReviewSummary(profileReview);
  const queueItem = Type.Object({
    review: reviewSummary,
    profileId: objectId,
    name: Type.Optional(Type.String()),
    profilePicture: Type.Optional(mediaViewSchema),
  });
  const queueResponse = Type.Object({
    items: Type.Array(queueItem),
    nextCursor: Type.Optional(objectId),
  });
  const pendingCountResponse = Type.Object({
    pending: Type.Integer({ minimum: 0 }),
  });
  const detailsResponse = Type.Object({
    review: reviewSummary,
    profileId: objectId,
    name: Type.Optional(Type.String()),
    ...createDatingDetails(profile),
    profilePicture: Type.Optional(mediaViewSchema),
    media: Type.Array(mediaViewSchema),
    verificationSelfie: Type.Optional(mediaViewSchema),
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
  return { queueResponse, pendingCountResponse, detailsResponse, decisionBody, reviewSummary };
}

export type ReviewDecision = Static<ReturnType<typeof createProfileReviewSchemas>["decisionBody"]>;
