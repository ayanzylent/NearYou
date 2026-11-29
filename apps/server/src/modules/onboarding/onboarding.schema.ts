import { type Static, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { objectId } from "../../schemas/http.js";
import { createDatingDetails, createReviewSummary } from "../../schemas/profile.js";

const birthDate = Type.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
export function createOnboardingSchemas({ account, profile, profileReview }: Constants) {
  const gallery = Type.Array(objectId, { maxItems: profile.maxGalleryImages, uniqueItems: true });
  const datingDetails = createDatingDetails(profile);
  const reviewSummary = createReviewSummary(profileReview);
  const optionalDetails = Type.Required(Type.Object(datingDetails)).properties;
  const detailsBody = Type.Object(
    {
      name: Type.String({ minLength: 1, maxLength: profile.maxNameLength }),
      dateOfBirth: birthDate,
      adultConfirmed: Type.Literal(true),
      ...datingDetails,
      bio: Type.Optional(Type.Union([optionalDetails.bio, Type.Null()])),
      interests: Type.Optional(Type.Union([optionalDetails.interests, Type.Null()])),
      relationshipIntention: Type.Optional(
        Type.Union([optionalDetails.relationshipIntention, Type.Null()]),
      ),
    },
    { additionalProperties: false },
  );
  const galleryBody = Type.Object({ media: gallery }, { additionalProperties: false });
  const onboardingSnapshot = Type.Object({
    status: Type.Enum(account.accountStates),
    revision: Type.Optional(Type.Integer()),
    nextStep: Type.Enum([
      "restricted",
      "details",
      "preferences",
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
  return { detailsBody, galleryBody, onboardingSnapshot, reviewSummary };
}

type OnboardingSchemas = ReturnType<typeof createOnboardingSchemas>;
export type DetailsInput = Static<OnboardingSchemas["detailsBody"]>;
export type GalleryInput = Static<OnboardingSchemas["galleryBody"]>;
export type OnboardingStep = Static<OnboardingSchemas["onboardingSnapshot"]>["nextStep"];
