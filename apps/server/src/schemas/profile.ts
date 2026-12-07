import { Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../plugins/constants.plugin.js";
import { isoDate, objectId } from "./http.js";

export const birthDate = Type.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });

export function createProfilePreferences({ genders, minAge, maxAge }: Constants["profile"]) {
  const ageRange = Type.Object(
    {
      min: Type.Integer({ minimum: minAge, maximum: maxAge }),
      max: Type.Integer({ minimum: minAge, maximum: maxAge }),
    },
    { additionalProperties: false },
  );
  return Type.Object(
    {
      genders: Type.Array(Type.Enum(genders), {
        minItems: 1,
        maxItems: genders.length,
        uniqueItems: true,
      }),
      ageRange,
    },
    { additionalProperties: false },
  );
}

export function createDatingDetails(profile: Constants["profile"]) {
  const { genders, intentions, interests, maxBioLength, maxInterests } = profile;
  return {
    gender: Type.Optional(Type.Enum(genders)),
    preferences: Type.Optional(createProfilePreferences(profile)),
    bio: Type.Optional(Type.String({ maxLength: maxBioLength })),
    interests: Type.Optional(
      Type.Array(Type.Enum(interests), {
        maxItems: maxInterests,
        uniqueItems: true,
      }),
    ),
    relationshipIntention: Type.Optional(Type.Enum(intentions)),
  };
}

export function createReviewSummary({ reviewStates }: Constants["profileReview"]) {
  return Type.Object({
    id: objectId,
    submittedRevision: Type.Integer(),
    status: Type.Enum(reviewStates),
    submittedAt: isoDate,
    decidedAt: Type.Optional(isoDate),
    reason: Type.Optional(Type.String()),
  });
}
