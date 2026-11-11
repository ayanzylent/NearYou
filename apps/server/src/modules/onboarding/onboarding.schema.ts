import { type Static, Type } from "@fastify/type-provider-typebox";
import { accountStates, maxGalleryImages, uploadSlots } from "../../constants/domain.js";
import { objectId } from "../../schemas/http.js";
import { datingDetails, reviewSummary } from "../../schemas/profile.js";

const birthDate = Type.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
const gallery = Type.Array(objectId, { maxItems: maxGalleryImages, uniqueItems: true });
export const revisionHeaders = Type.Object({
  "if-match": Type.Optional(Type.String({ pattern: '^"[0-9]{1,15}"$' })),
});
export const uploadParams = Type.Object({ slot: Type.Enum(uploadSlots) });

export const detailsBody = Type.Object(
  {
    name: Type.String({ minLength: 1, maxLength: 80 }),
    dateOfBirth: birthDate,
    adultConfirmed: Type.Literal(true),
    ...datingDetails,
  },
  { additionalProperties: false },
);
export type DetailsInput = Static<typeof detailsBody>;
export const galleryBody = Type.Object({ media: gallery }, { additionalProperties: false });

export const onboardingSnapshot = Type.Object({
  status: Type.Enum(accountStates),
  launchNeighborhood: Type.Optional(Type.String()),
  revision: Type.Optional(Type.Integer()),
  nextStep: Type.Enum([
    "restricted",
    "details",
    "photo",
    "verification",
    "review",
    "under-review",
    "approved",
  ]),
  details: Type.Optional(
    Type.Object({
      name: Type.String(),
      dateOfBirth: Type.Optional(birthDate),
      ...datingDetails,
    }),
  ),
  profilePicture: Type.Optional(objectId),
  media: Type.Optional(gallery),
  hasVerificationSelfie: Type.Optional(Type.Boolean()),
  review: Type.Optional(reviewSummary),
});
