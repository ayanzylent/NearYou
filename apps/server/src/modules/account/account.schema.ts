import { type Static, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { mediaViewSchema, objectId } from "../../schemas/http.js";
import { birthDate, createDatingDetails } from "../../schemas/profile.js";

export function createAccountSchemas({ profile }: Constants) {
  const gallery = Type.Array(objectId, { maxItems: profile.maxGalleryImages, uniqueItems: true });
  const galleryViews = Type.Array(mediaViewSchema, { maxItems: profile.maxGalleryImages });
  const datingDetails = createDatingDetails(profile);
  const requiredDetails = Type.Required(Type.Object(datingDetails)).properties;

  const detailsBody = Type.Object(
    {
      name: Type.String({ minLength: 1, maxLength: profile.maxNameLength }),
      dateOfBirth: birthDate,
      gender: requiredDetails.gender,
      preferences: requiredDetails.preferences,
      bio: Type.Optional(Type.Union([requiredDetails.bio, Type.Null()])),
      interests: Type.Optional(Type.Union([requiredDetails.interests, Type.Null()])),
      relationshipIntention: Type.Optional(
        Type.Union([requiredDetails.relationshipIntention, Type.Null()]),
      ),
    },
    { additionalProperties: false },
  );

  const photosBody = Type.Object(
    { profilePicture: objectId, media: gallery },
    { additionalProperties: false },
  );

  const accountSnapshot = Type.Object({
    id: objectId,
    email: Type.Optional(Type.String()),
    authProviders: Type.Array(Type.String()),
    revision: Type.Integer(),
    details: Type.Object({
      name: Type.String(),
      dateOfBirth: birthDate,
      gender: requiredDetails.gender,
      preferences: requiredDetails.preferences,
      bio: Type.Optional(requiredDetails.bio),
      interests: Type.Array(Type.Enum(profile.interests)),
      relationshipIntention: Type.Optional(requiredDetails.relationshipIntention),
    }),
    profilePicture: Type.Optional(mediaViewSchema),
    media: galleryViews,
  });

  const deleteAccountResponse = Type.Object({
    deleted: Type.Literal(true),
  });

  return { detailsBody, photosBody, accountSnapshot, deleteAccountResponse };
}

type AccountSchemas = ReturnType<typeof createAccountSchemas>;
export type AccountDetailsInput = Static<AccountSchemas["detailsBody"]>;
export type AccountPhotosInput = Static<AccountSchemas["photosBody"]>;
