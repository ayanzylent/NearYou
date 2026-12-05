import { type Static, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { mediaViewSchema, objectId } from "../../schemas/http.js";
import { createDatingDetails, createReviewSummary } from "../../schemas/profile.js";

const birthDate = Type.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
export function createOnboardingSchemas({
  account,
  onboarding,
  profile,
  profileReview,
}: Constants) {
  const gallery = Type.Array(objectId, { maxItems: profile.maxGalleryImages, uniqueItems: true });
  const galleryViews = Type.Array(mediaViewSchema, { maxItems: profile.maxGalleryImages });
  const datingDetails = createDatingDetails(profile);
  const reviewSummary = createReviewSummary(profileReview);
  const optionalDetails = Type.Required(Type.Object(datingDetails)).properties;
  const detailsBody = Type.Object(
    {
      name: Type.String({ minLength: 1, maxLength: profile.maxNameLength }),
      dateOfBirth: birthDate,
      ...datingDetails,
      bio: Type.Optional(Type.Union([optionalDetails.bio, Type.Null()])),
      interests: Type.Optional(Type.Union([optionalDetails.interests, Type.Null()])),
      relationshipIntention: Type.Optional(
        Type.Union([optionalDetails.relationshipIntention, Type.Null()]),
      ),
    },
    { additionalProperties: false },
  );
  const photosBody = Type.Object(
    { profilePicture: objectId, media: gallery },
    { additionalProperties: false },
  );
  const submitBody = Type.Object(
    { verificationSelfieId: Type.Optional(objectId) },
    { additionalProperties: false },
  );
  const onboardingSnapshot = Type.Object({
    status: Type.Enum(account.accountStates),
    revision: Type.Optional(Type.Integer()),
    nextStep: Type.Enum(onboarding.onboardingNextSteps),
    details: Type.Optional(
      Type.Object({
        name: Type.String(),
        dateOfBirth: Type.Optional(birthDate),
        ...datingDetails,
      }),
    ),
    profilePicture: Type.Optional(mediaViewSchema),
    media: Type.Optional(galleryViews),
    verificationSelfie: Type.Optional(mediaViewSchema),
    hasVerificationSelfie: Type.Optional(Type.Boolean()),
    review: Type.Optional(reviewSummary),
  });
  return { detailsBody, photosBody, submitBody, onboardingSnapshot, reviewSummary };
}

type OnboardingSchemas = ReturnType<typeof createOnboardingSchemas>;
export type DetailsInput = Static<OnboardingSchemas["detailsBody"]>;
export type PhotosInput = Static<OnboardingSchemas["photosBody"]>;
export type SubmitInput = Static<OnboardingSchemas["submitBody"]>;
export type OnboardingStep = Static<OnboardingSchemas["onboardingSnapshot"]>["nextStep"];
