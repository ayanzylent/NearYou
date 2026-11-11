import { Type } from "@fastify/type-provider-typebox";
import { genders, intentions, reviewStates } from "../constants/domain.js";
import { isoDate, objectId } from "./http.js";

const ageRange = Type.Object(
  {
    min: Type.Integer({ minimum: 18, maximum: 100 }),
    max: Type.Integer({ minimum: 18, maximum: 100 }),
  },
  { additionalProperties: false },
);
const preferences = Type.Object(
  {
    genders: Type.Array(Type.Enum(genders), { minItems: 1, maxItems: 3, uniqueItems: true }),
    ageRange,
  },
  { additionalProperties: false },
);

export const datingDetails = {
  gender: Type.Optional(Type.Enum(genders)),
  preferences: Type.Optional(preferences),
  bio: Type.Optional(Type.String({ maxLength: 500 })),
  interests: Type.Optional(
    Type.Array(Type.String({ minLength: 1, maxLength: 40 }), { maxItems: 12, uniqueItems: true }),
  ),
  relationshipIntention: Type.Optional(Type.Enum(intentions)),
};

export const reviewSummary = Type.Object({
  id: objectId,
  submittedRevision: Type.Integer(),
  status: Type.Enum(reviewStates),
  submittedAt: isoDate,
  decidedAt: Type.Optional(isoDate),
  reason: Type.Optional(Type.String()),
});
