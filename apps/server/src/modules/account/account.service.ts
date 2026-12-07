import mongoose, { type ClientSession, Types } from "mongoose";
import { Profile } from "../../db/models/profile.model.js";
import { Users } from "../../db/models/user.model.js";
import { clock } from "../../lib/clock.js";
import { ApiError } from "../../lib/http.js";
import { adultMemberAge, validateBirthDate } from "../../lib/member-eligibility.js";
import { applyProfilePhotoUpdates, signAttachedProfileMedia } from "../../lib/profile-media.js";
import type { MediaStore } from "../../lib/storage.js";
import { lockAccountWithStatuses } from "../../middleware/permissions.middleware.js";
import type { Constants } from "../../plugins/constants.plugin.js";
import { purgeAccountData } from "../account-moderation/account-moderation.service.js";
import { hasPreferences } from "../profile-review/profile-review.service.js";
import type { AccountDetailsInput, AccountPhotosInput } from "./account.schema.js";

async function readAccountSnapshot(
  ownerId: string,
  session: ClientSession,
  storage: MediaStore,
  constants: Constants,
) {
  const user = await Users.findOne({ _id: new Types.ObjectId(ownerId) }, { session });
  if (!user) throw new ApiError(401, "SIGN_IN_REQUIRED");
  if (user.role !== "member") throw new ApiError(403, "ROLE_FORBIDDEN");
  if ((user.status ?? "active") !== "approved") throw new ApiError(403, "ACCOUNT_RESTRICTED");

  const profile = await Profile.findById(ownerId, null, { session }).lean().exec();
  const now = clock.now();
  const adult = adultMemberAge(user.dateOfBirth, now, constants.profile) !== undefined;
  const gender = profile?.gender ?? undefined;
  const preferences = profile?.preferences ?? undefined;
  if (
    !profile ||
    !adult ||
    !user.dateOfBirth ||
    !gender ||
    !constants.profile.genders.includes(gender) ||
    !preferences ||
    !hasPreferences(preferences, constants.profile)
  ) {
    throw new ApiError(409, "PROFILE_INCOMPLETE");
  }

  const accountCollection = mongoose.connection
    .getClient()
    .db()
    .collection<{ providerId?: unknown }>("account");
  const [accounts, { profilePictureView, mediaViews }] = await Promise.all([
    accountCollection
      .find({ userId: user._id }, { session, projection: { providerId: 1 } })
      .toArray(),
    signAttachedProfileMedia({
      ownerId,
      profilePicture: profile.profilePicture,
      media: profile.media,
      storage,
      now,
      session,
    }),
  ]);
  const authProviders = [
    ...new Set(
      accounts
        .map((entry) => entry.providerId)
        .filter(
          (provider): provider is string => typeof provider === "string" && provider.length > 0,
        ),
    ),
  ];

  return {
    id: ownerId,
    email: user.email ?? undefined,
    authProviders,
    revision: profile.revision,
    details: {
      name: user.name,
      dateOfBirth: user.dateOfBirth,
      gender,
      preferences,
      bio: profile.bio ?? undefined,
      interests: profile.interests ?? [],
      relationshipIntention: profile.relationshipIntention ?? undefined,
    },
    profilePicture: profilePictureView,
    media: mediaViews,
  };
}

export function getAccountSnapshot(ownerId: string, storage: MediaStore, constants: Constants) {
  return mongoose.connection.transaction(
    (session) => readAccountSnapshot(ownerId, session, storage, constants),
    { readConcern: { level: "snapshot" } },
  );
}

export async function saveAccountDetails(
  ownerId: string,
  revision: number,
  details: AccountDetailsInput,
  storage: MediaStore,
  constants: Constants,
) {
  validateBirthDate(details.dateOfBirth, clock.now(), constants.profile);
  const name = details.name.trim();
  if (!name) throw new ApiError(422, "INVALID_NAME");
  if (details.preferences.ageRange.min > details.preferences.ageRange.max) {
    throw new ApiError(422, "INVALID_AGE_RANGE");
  }

  return mongoose.connection.transaction(async (session) => {
    await lockAccountWithStatuses(ownerId, session, ["member"], ["approved"]);
    const profile = await Profile.findById(ownerId, null, { session }).lean().exec();
    if (!profile) throw new ApiError(409, "PROFILE_INCOMPLETE");
    if (profile.revision !== revision) throw new ApiError(412, "STALE_REVISION");

    await Users.updateOne(
      { _id: new Types.ObjectId(ownerId) },
      { $set: { name, dateOfBirth: details.dateOfBirth }, $currentDate: { updatedAt: true } },
      { session },
    );

    const trimmedBio = typeof details.bio === "string" ? details.bio.trim() : undefined;
    const clearBio = details.bio === null || trimmedBio === "";
    const clearIntention = details.relationshipIntention === null;
    const setFields: Record<string, unknown> = {
      gender: details.gender,
      preferences: details.preferences,
    };
    if (!clearBio && trimmedBio !== undefined) setFields.bio = trimmedBio;
    if (!clearIntention && details.relationshipIntention !== undefined) {
      setFields.relationshipIntention = details.relationshipIntention;
    }
    if (details.interests !== undefined) {
      setFields.interests = details.interests === null ? [] : details.interests;
    }
    const unsetFields = {
      ...(clearBio && { bio: 1 }),
      ...(clearIntention && { relationshipIntention: 1 }),
    };

    const updated = await Profile.updateOne(
      { _id: ownerId, revision },
      {
        $set: setFields,
        ...(Object.keys(unsetFields).length > 0 && { $unset: unsetFields }),
        $inc: { revision: 1 },
      },
      { session, runValidators: true },
    );
    if (!updated.matchedCount) throw new ApiError(412, "STALE_REVISION");

    return readAccountSnapshot(ownerId, session, storage, constants);
  });
}

export async function saveAccountPhotos(
  ownerId: string,
  revision: number,
  input: AccountPhotosInput,
  storage: MediaStore,
  constants: Constants,
) {
  return mongoose.connection.transaction(async (session) => {
    await lockAccountWithStatuses(ownerId, session, ["member"], ["approved"]);
    const profile = await Profile.findById(ownerId, null, { session }).lean().exec();
    if (!profile) throw new ApiError(409, "PROFILE_INCOMPLETE");
    if (profile.revision !== revision) throw new ApiError(412, "STALE_REVISION");

    await applyProfilePhotoUpdates({
      ownerId,
      profile,
      profilePictureId: input.profilePicture,
      galleryIds: input.media,
      now: clock.now(),
      session,
    });

    return readAccountSnapshot(ownerId, session, storage, constants);
  });
}

export async function deleteAccount(ownerId: string) {
  const now = clock.now();
  return mongoose.connection.transaction(async (session) => {
    await lockAccountWithStatuses(ownerId, session, ["member"], ["approved"]);
    const deleted = await purgeAccountData(ownerId, now, session);
    if (!deleted) throw new ApiError(401, "SIGN_IN_REQUIRED");
    return { deleted: true as const };
  });
}
