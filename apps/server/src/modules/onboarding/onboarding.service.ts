import { type ClientSession, Types } from "mongoose";
import {
  maxGalleryImages,
  selfieDraftLifetime,
  uploadLifetime,
  type uploadSlots,
} from "../../constants/domain.js";
import type { Models } from "../../db/models/index.js";
import type { Database } from "../../lib/database.js";
import { ApiError } from "../../lib/http.js";
import { normalizedContentType, normalizeImage } from "../../lib/image.js";
import type { AuthenticatedUser } from "../../middleware/access.js";
import type { Services } from "../../types/services.js";
import { presentReview } from "../profile-review/profile-review.service.js";
import type { DetailsInput } from "./onboarding.schema.js";

type Profile = NonNullable<Awaited<ReturnType<typeof loadProfile>>>;
type Review = NonNullable<Awaited<ReturnType<typeof loadReview>>>;
type UploadSlot = (typeof uploadSlots)[number];

function loadProfile(models: Models, id: string, session?: ClientSession) {
  return models.Profile.findById(id, null, { session }).lean().exec();
}

function loadReview(models: Models, id: Types.ObjectId, session?: ClientSession) {
  return models.Review.findById(id, null, { session }).lean().exec();
}

const indiaCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function validateBirthDate(value: string, now: Date) {
  const dob = new Date(`${value}T00:00:00.000Z`);
  if (
    !Number.isFinite(dob.valueOf()) ||
    dob.toISOString().slice(0, 10) !== value ||
    value < "0001"
  ) {
    throw new ApiError(422, "INVALID_BIRTH_DATE");
  }
  const parts = indiaCalendar.formatToParts(now);
  const year = parts.find(({ type }) => type === "year")?.value;
  const month = parts.find(({ type }) => type === "month")?.value;
  const day = parts.find(({ type }) => type === "day")?.value;
  if (value > `${year}-${month}-${day}`) throw new ApiError(422, "INVALID_BIRTH_DATE");
  const latestAdultBirthDate = `${Number(year) - 18}-${month}-${day}`;
  if (value > latestAdultBirthDate) throw new ApiError(422, "ADULT_REQUIRED");
}

async function currentReview(models: Models, profile: Profile | null, session?: ClientSession) {
  return profile?.currentReviewId ? loadReview(models, profile.currentReviewId, session) : null;
}

function assertEditable(profile: Profile | null, review: Review | null, revision: number) {
  if ((profile?.revision ?? 0) !== revision) throw new ApiError(412, "STALE_REVISION");
  if (review?.status === "pending" || review?.status === "approved") {
    throw new ApiError(409, "PROFILE_LOCKED");
  }
}

async function assertActive(users: Database["users"], id: string, session: ClientSession) {
  const user = await users.findOne({ _id: new Types.ObjectId(id) }, { session });
  if (!user) throw new ApiError(401, "SIGN_IN_REQUIRED");
  if (user.status && user.status !== "active") throw new ApiError(403, "ACCOUNT_RESTRICTED");
  return user;
}

function hasDatingDetails(profile: Profile | null) {
  return Boolean(profile?.gender && profile.preferences);
}

function hasFreshSelfie(profile: Profile, review: Review | null) {
  return Boolean(
    profile.verificationSelfieId &&
      (review?.status !== "changes_requested" ||
        !profile.verificationSelfieId.equals(review.verificationSelfieId)),
  );
}

export async function getSnapshot(services: Services, user: AuthenticatedUser) {
  const status = user.status ?? "active";
  if (status !== "active") {
    return { status, nextStep: "restricted" as const };
  }
  const { models } = services.database;
  const profile = await loadProfile(models, user._id.toHexString());
  const review = await currentReview(models, profile);
  let nextStep: "details" | "photo" | "verification" | "review" | "under-review" | "approved" =
    "details";
  if (review?.status === "approved") {
    nextStep = "approved";
  } else if (review?.status === "pending") {
    nextStep = "under-review";
  } else if (profile && hasDatingDetails(profile)) {
    nextStep = !profile.profilePicture
      ? "photo"
      : hasFreshSelfie(profile, review)
        ? "review"
        : "verification";
  }
  return {
    status,
    nextStep,
    launchNeighborhood: services.config.launchNeighborhood,
    revision: profile?.revision ?? 0,
    details: {
      name: user.name,
      dateOfBirth: user.dateOfBirth ?? undefined,
      gender: profile?.gender ?? undefined,
      preferences: profile?.preferences ?? undefined,
      bio: profile?.bio ?? undefined,
      interests: profile?.interests ?? [],
      relationshipIntention: profile?.relationshipIntention ?? undefined,
    },
    profilePicture: profile?.profilePicture?.toHexString(),
    media: profile?.media.map((id) => id.toHexString()) ?? [],
    hasVerificationSelfie: profile ? hasFreshSelfie(profile, review) : false,
    review: review ? presentReview(review) : undefined,
  };
}

export async function saveDetails(
  services: Services,
  id: string,
  revision: number,
  details: DetailsInput,
) {
  validateBirthDate(details.dateOfBirth, services.now());
  const name = details.name.trim();
  if (!name) throw new ApiError(422, "INVALID_NAME");
  const range = details.preferences?.ageRange;
  if (range && range.min > range.max) throw new ApiError(422, "INVALID_AGE_RANGE");

  const { connection, models, users } = services.database;
  return connection.transaction(async (session) => {
    await assertActive(users, id, session);
    const profile = await loadProfile(models, id, session);
    assertEditable(profile, await currentReview(models, profile, session), revision);
    const user = await users.findOneAndUpdate(
      { _id: new Types.ObjectId(id) },
      { $set: { name, dateOfBirth: details.dateOfBirth }, $currentDate: { updatedAt: true } },
      { session, returnDocument: "after" },
    );
    if (!user) throw new ApiError(401, "SIGN_IN_REQUIRED");

    // Each PUT carries the current details form. Optional values may be filled in later.
    const { gender, preferences, bio, relationshipIntention, interests } = details;
    if (!profile) {
      await models.Profile.create(
        [{ _id: id, gender, preferences, bio, relationshipIntention, interests }],
        { session },
      );
    } else {
      await models.Profile.updateOne(
        { _id: id, revision },
        {
          $set: { gender, preferences, bio, relationshipIntention, interests },
          $inc: { revision: 1 },
        },
        { session, runValidators: true },
      );
    }
    return user;
  });
}

async function queueRemoval(
  models: Models,
  ids: Types.ObjectId[],
  now: Date,
  session: ClientSession,
) {
  if (!ids.length) return;
  await models.Media.updateMany(
    { _id: { $in: ids }, state: "attached" },
    { $set: { state: "delete_pending", deleteAfter: now } },
    { session },
  );
}

export async function uploadMedia(
  services: Services,
  ownerId: string,
  revision: number,
  slot: UploadSlot,
  bytes: Buffer,
) {
  const { connection, models, users } = services.database;
  const check = async (session?: ClientSession) => {
    const profile = await loadProfile(models, ownerId, session);
    const review = await currentReview(models, profile, session);
    assertEditable(profile, review, revision);
    if (!profile) throw new ApiError(409, "DETAILS_REQUIRED");
    if (slot === "gallery" && profile.media.length >= maxGalleryImages) {
      throw new ApiError(409, "GALLERY_FULL");
    }
    return { profile, review };
  };
  await check();
  const normalized = await normalizeImage(bytes);
  const assetId = new Types.ObjectId();
  const kind = slot === "verification-selfie" ? "verification_selfie" : "profile_photo";
  const objectKey = `${kind}/${assetId.toHexString()}.jpg`;
  const now = services.now();
  await models.Media.create({
    _id: assetId,
    ownerId,
    kind,
    objectKey,
    contentType: normalizedContentType,
    sizeBytes: normalized.byteLength,
    state: "uploading",
    createdAt: now,
    deleteAfter: new Date(now.getTime() + uploadLifetime),
  });
  try {
    await services.storage.put(objectKey, normalized, normalizedContentType);
  } catch {
    throw new ApiError(503, "MEDIA_UNAVAILABLE");
  }

  await connection.transaction(async (session) => {
    await assertActive(users, ownerId, session);
    const { profile, review } = await check(session);
    const deleteAfter = new Date(services.now().getTime() + selfieDraftLifetime);
    const attachment = await models.Media.updateOne(
      { _id: assetId, state: "uploading", deleteAfter: { $gt: services.now() } },
      kind === "verification_selfie"
        ? { $set: { state: "attached", deleteAfter } }
        : { $set: { state: "attached" }, $unset: { deleteAfter: 1 } },
      { session },
    );
    if (!attachment.matchedCount) throw new ApiError(409, "UPLOAD_EXPIRED");
    const replacement =
      slot === "profile-picture" ? profile.profilePicture : profile.verificationSelfieId;
    const field = slot === "profile-picture" ? "profilePicture" : "verificationSelfieId";
    await models.Profile.updateOne(
      { _id: ownerId, revision },
      slot === "gallery"
        ? { $push: { media: assetId }, $inc: { revision: 1 } }
        : { $set: { [field]: assetId }, $inc: { revision: 1 } },
      { session, runValidators: true },
    );
    if (slot !== "gallery" && replacement && !replacement.equals(review?.verificationSelfieId)) {
      await queueRemoval(models, [replacement], services.now(), session);
    }
  });
}

export async function updateGallery(
  services: Services,
  ownerId: string,
  revision: number,
  media: string[],
) {
  const { connection, models, users } = services.database;
  await connection.transaction(async (session) => {
    await assertActive(users, ownerId, session);
    const profile = await loadProfile(models, ownerId, session);
    assertEditable(profile, await currentReview(models, profile, session), revision);
    if (!profile) throw new ApiError(409, "DETAILS_REQUIRED");
    const currentIds = new Set(profile.media.map((id) => id.toHexString()));
    if (media.some((id) => !currentIds.has(id))) throw new ApiError(422, "INVALID_GALLERY");
    const retained = new Set(media);
    await models.Profile.updateOne(
      { _id: ownerId, revision },
      { $set: { media }, $inc: { revision: 1 } },
      { session, runValidators: true },
    );
    await queueRemoval(
      models,
      profile.media.filter((id) => !retained.has(id.toHexString())),
      services.now(),
      session,
    );
  });
}

export async function getOwnerImage(services: Services, ownerId: string, id: string) {
  const { models } = services.database;
  const profile = await models.Profile.exists({
    _id: ownerId,
    $or: [{ profilePicture: id }, { media: id }],
  });
  if (!profile) throw new ApiError(404, "IMAGE_NOT_FOUND");
  const asset = await models.Media.findOne({
    _id: id,
    ownerId,
    kind: "profile_photo",
    state: "attached",
  }).lean();
  if (!asset) throw new ApiError(404, "IMAGE_NOT_FOUND");
  return asset;
}

export async function submitProfile(services: Services, id: string, revision: number) {
  const { connection, models, users } = services.database;
  return connection.transaction(async (session) => {
    const user = await assertActive(users, id, session);
    const existing = await models.Review.findOne(
      { profileId: id, submittedRevision: revision },
      null,
      {
        session,
      },
    ).lean();
    if (existing) return presentReview(existing);

    const profile = await loadProfile(models, id, session);
    const review = await currentReview(models, profile, session);
    assertEditable(profile, review, revision);
    if (
      !profile ||
      !user.dateOfBirth ||
      !hasDatingDetails(profile) ||
      !profile.profilePicture ||
      !profile.verificationSelfieId ||
      !hasFreshSelfie(profile, review)
    ) {
      throw new ApiError(422, "PROFILE_INCOMPLETE");
    }
    const now = services.now();
    const selfie = await models.Media.updateOne(
      {
        _id: profile.verificationSelfieId,
        ownerId: id,
        kind: "verification_selfie",
        state: "attached",
        deleteAfter: { $gt: now },
      },
      { $unset: { deleteAfter: 1 } },
      { session },
    );
    if (!selfie.matchedCount) throw new ApiError(422, "VERIFICATION_SELFIE_REQUIRED");

    const newReview = new models.Review({
      profileId: id,
      submittedRevision: revision,
      status: "pending",
      verificationSelfieId: profile.verificationSelfieId,
      submittedAt: now,
    });
    await newReview.save({ session });
    await models.Profile.updateOne(
      { _id: id, revision },
      { $set: { currentReviewId: newReview._id }, $inc: { revision: 1 } },
      { session },
    );
    if (review) await queueRemoval(models, [review.verificationSelfieId], now, session);
    return presentReview(newReview.toObject());
  });
}
