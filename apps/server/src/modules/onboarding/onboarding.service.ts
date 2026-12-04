import mongoose, { type ClientSession, Types } from "mongoose";
import { MediaAsset } from "../../db/models/media-asset.model.js";
import { Profile } from "../../db/models/profile.model.js";
import { ProfileReview } from "../../db/models/profile-review.model.js";
import { Users } from "../../db/models/user.model.js";
import { clock } from "../../lib/clock.js";
import { ApiError } from "../../lib/http.js";
import { adultMemberAge, validateBirthDate } from "../../lib/member-eligibility.js";
import { type MediaStore, signMediaView } from "../../lib/storage.js";
import { lockAccountActor } from "../../middleware/permissions.middleware.js";
import type { Constants, MediaKind } from "../../plugins/constants.plugin.js";
import {
  attachedPhoto,
  attachedSelfie,
  hasPreferences,
  presentReview,
  validateSubmission,
} from "../profile-review/profile-review.service.js";
import type { DetailsInput, OnboardingStep } from "./onboarding.schema.js";

type Draft = Awaited<ReturnType<typeof loadDraft>>;
type ReviewStatus = NonNullable<Draft["review"]>["status"];
type UploadTarget = { ownerId: string; revision: number; slot: MediaKind; replace?: string };

async function loadDraft(ownerId: string, session?: ClientSession) {
  const profile = await Profile.findById(ownerId, null, { session }).lean().exec();
  const review = profile?.currentReviewId
    ? await ProfileReview.findOne({ _id: profile.currentReviewId, profileId: profile._id }, null, {
        session,
      })
        .lean()
        .exec()
    : null;
  return { profile, review };
}

async function loadEditableDraft(ownerId: string, revision: number, session?: ClientSession) {
  const draft = await loadDraft(ownerId, session);
  const { profile, review } = draft;
  if ((profile?.revision ?? 0) !== revision) throw new ApiError(412, "STALE_REVISION");
  if (review?.status === "pending" || review?.status === "approved") {
    throw new ApiError(409, "PROFILE_LOCKED");
  }
  return draft;
}

function draftSelfie({ profile, review }: Draft) {
  const id = profile?.verificationSelfieId;
  if (id && (review?.status !== "changes_requested" || !id.equals(review.verificationSelfieId))) {
    return id;
  }
}

function isLockedReview(review: Draft["review"]) {
  return review?.status === "approved" || review?.status === "pending";
}

export function activeSelfieQuery(ownerId: string, draft: Draft, now: Date) {
  const { review } = draft;
  const locked = isLockedReview(review);
  const selfieId = locked ? review?.verificationSelfieId : draftSelfie(draft);
  if (!selfieId) return null;
  return {
    selfieId,
    filter: {
      ...attachedSelfie(ownerId, selfieId),
      ...(locked ? {} : { deleteAfter: { $gt: now } }),
    },
  };
}

export function nextOnboardingStep({
  reviewStatus,
  hasDetails,
  hasPreferences,
  hasProfilePicture,
}: {
  reviewStatus?: ReviewStatus;
  hasDetails: boolean;
  hasPreferences: boolean;
  hasProfilePicture: boolean;
}): OnboardingStep {
  if (reviewStatus === "approved") return "approved";
  if (reviewStatus === "pending") return "under-review";
  if (!hasDetails) return "details";
  if (!hasPreferences) return "preferences";
  if (!hasProfilePicture) return "photo";
  return "verification";
}

export function getSnapshot(ownerId: string, storage: MediaStore, constants: Constants) {
  return mongoose.connection.transaction(
    (session) => readSnapshot(ownerId, session, storage, constants),
    {
      readConcern: { level: "snapshot" },
    },
  );
}

export async function readSnapshot(
  ownerId: string,
  session: ClientSession,
  storage: MediaStore,
  constants: Constants,
) {
  const user = await Users.findOne({ _id: new Types.ObjectId(ownerId) }, { session });
  if (!user) throw new ApiError(401, "SIGN_IN_REQUIRED");
  if (user.role !== "member") throw new ApiError(403, "ROLE_FORBIDDEN");
  const status = user.status ?? "active";
  if (!constants.account.unrestrictedMemberStates.some((state) => state === status)) {
    return { status, nextStep: "restricted" as const };
  }
  const draft = await loadDraft(ownerId, session);
  const { profile, review } = draft;
  const now = clock.now();
  const adult = adultMemberAge(user.dateOfBirth, now, constants.profile) !== undefined;
  if (review?.status === "approved" && (!adult || status !== "approved")) {
    return { status, nextStep: "restricted" as const };
  }
  const locked = isLockedReview(review);
  const selfieQuery = activeSelfieQuery(ownerId, draft, now);
  const hasVerificationSelfie = Boolean(
    selfieQuery && (await MediaAsset.exists(selfieQuery.filter).session(session)),
  );
  const profilePicture = profile?.profilePicture;
  const hasProfilePicture = Boolean(
    profilePicture &&
      (locked ||
        (await MediaAsset.exists({
          _id: profilePicture,
          ...attachedPhoto(ownerId, "profile"),
        }).session(session))),
  );
  const galleryIds = profile?.media ?? [];
  let visibleGalleryIds = galleryIds;
  if (galleryIds.length && !locked) {
    const verifiedGallery = await MediaAsset.find(
      { _id: { $in: galleryIds }, ...attachedPhoto(ownerId, "gallery") },
      { _id: 1 },
      { session },
    ).lean();
    const verifiedSet = new Set(verifiedGallery.map(({ _id }) => _id.toHexString()));
    visibleGalleryIds = galleryIds.filter((id) => verifiedSet.has(id.toHexString()));
  }
  const [profilePictureView, mediaViews, verificationSelfieView] = await Promise.all([
    hasProfilePicture && profilePicture
      ? signMediaView(storage, profilePicture, "profile", now)
      : undefined,
    Promise.all(visibleGalleryIds.map((id) => signMediaView(storage, id, "gallery", now))),
    hasVerificationSelfie && selfieQuery
      ? signMediaView(storage, selfieQuery.selfieId, "selfie", now)
      : undefined,
  ]);
  const preferences = profile?.preferences ?? undefined;
  const validPreferences = hasPreferences(preferences, constants.profile);
  return {
    status,
    nextStep: nextOnboardingStep({
      reviewStatus: review?.status,
      hasDetails: adult && Boolean(profile?.gender),
      hasPreferences: validPreferences,
      hasProfilePicture,
    }),
    revision: profile?.revision ?? 0,
    details: {
      name: user.name,
      dateOfBirth: adult ? user.dateOfBirth : undefined,
      gender: profile?.gender ?? undefined,
      preferences: validPreferences ? preferences : undefined,
      bio: profile?.bio ?? undefined,
      interests: profile?.interests ?? [],
      relationshipIntention: profile?.relationshipIntention ?? undefined,
    },
    profilePicture: profilePictureView,
    media: mediaViews,
    verificationSelfie: verificationSelfieView,
    hasVerificationSelfie,
    review: review ? presentReview(review) : undefined,
  };
}

export async function saveDetails(
  ownerId: string,
  revision: number,
  details: DetailsInput,
  storage: MediaStore,
  constants: Constants,
) {
  validateBirthDate(details.dateOfBirth, clock.now(), constants.profile);
  const name = details.name.trim();
  if (!name) throw new ApiError(422, "INVALID_NAME");
  const range = details.preferences?.ageRange;
  if (range && range.min > range.max) throw new ApiError(422, "INVALID_AGE_RANGE");

  return mongoose.connection.transaction(async (session) => {
    await lockAccountActor(ownerId, session, constants.account, "member");
    const { profile } = await loadEditableDraft(ownerId, revision, session);
    await Users.updateOne(
      { _id: new Types.ObjectId(ownerId) },
      { $set: { name, dateOfBirth: details.dateOfBirth }, $currentDate: { updatedAt: true } },
      { session },
    );

    const { gender, preferences, bio, relationshipIntention, interests } = details;
    if (!profile) {
      await Profile.create(
        [
          {
            _id: ownerId,
            gender,
            preferences,
            bio: bio ?? undefined,
            relationshipIntention: relationshipIntention ?? undefined,
            interests: interests ?? [],
          },
        ],
        { session },
      );
    } else {
      const unset = {
        ...(bio === null && { bio: 1 }),
        ...(relationshipIntention === null && { relationshipIntention: 1 }),
      };
      await Profile.updateOne(
        { _id: ownerId, revision },
        {
          $set: {
            gender,
            preferences,
            bio: bio ?? undefined,
            relationshipIntention: relationshipIntention ?? undefined,
            interests: interests === null ? [] : interests,
          },
          ...(Object.keys(unset).length > 0 && { $unset: unset }),
          $inc: { revision: 1 },
        },
        { session, runValidators: true },
      );
    }
    return readSnapshot(ownerId, session, storage, constants);
  });
}

async function queueRemoval(
  ownerId: string,
  kind: MediaKind,
  ids: Types.ObjectId[],
  now: Date,
  session: ClientSession,
) {
  if (!ids.length) return;
  await MediaAsset.updateMany(
    { _id: { $in: ids }, ownerId, kind, state: "attached" },
    { $set: { state: "delete_pending", deleteAfter: now } },
    { session },
  );
}

export async function loadUploadDraft(
  { ownerId, revision, slot, replace }: UploadTarget,
  session: ClientSession,
  constants: Constants,
) {
  if (replace && slot !== "gallery") throw new ApiError(422, "INVALID_GALLERY_REPLACEMENT");
  const { profile, review } = await loadEditableDraft(ownerId, revision, session);
  if (!profile) throw new ApiError(409, "DETAILS_REQUIRED");
  const replacement = replace ? profile.media?.find((image) => image.equals(replace)) : undefined;
  if (replace && !replacement) throw new ApiError(422, "INVALID_GALLERY_REPLACEMENT");
  if (
    slot === "gallery" &&
    !replacement &&
    (profile.media?.length ?? 0) >= constants.profile.maxGalleryImages
  ) {
    throw new ApiError(409, "GALLERY_FULL");
  }
  return { profile, review, replacement };
}

export async function attachUpload(
  target: UploadTarget,
  assetId: Types.ObjectId,
  attachedAt: Date,
  session: ClientSession,
  constants: Constants,
) {
  const { ownerId, revision, slot } = target;
  const {
    profile,
    review,
    replacement: galleryReplacement,
  } = await loadUploadDraft(target, session, constants);
  const update = { $inc: { revision: 1 } };
  const options = { session, runValidators: true };
  const filter = { _id: ownerId, revision };
  let replacement = galleryReplacement;
  if (slot === "gallery") {
    if (galleryReplacement) {
      const media = profile.media.map((image) =>
        image.equals(galleryReplacement) ? assetId : image,
      );
      await Profile.updateOne(filter, { ...update, $set: { media } }, options);
    } else {
      await Profile.updateOne(filter, { ...update, $push: { media: assetId } }, options);
    }
  } else {
    const field = slot === "profile" ? "profilePicture" : "verificationSelfieId";
    replacement = profile[field] ?? undefined;
    await Profile.updateOne(filter, { ...update, $set: { [field]: assetId } }, options);
  }
  if (replacement && !replacement.equals(review?.verificationSelfieId)) {
    await queueRemoval(ownerId, slot, [replacement], attachedAt, session);
  }
}

export async function updateGallery(
  ownerId: string,
  revision: number,
  media: string[],
  storage: MediaStore,
  constants: Constants,
) {
  return mongoose.connection.transaction(async (session) => {
    await lockAccountActor(ownerId, session, constants.account, "member");
    const { profile } = await loadEditableDraft(ownerId, revision, session);
    if (!profile) throw new ApiError(409, "DETAILS_REQUIRED");
    const currentMedia = profile.media ?? [];
    const currentIds = new Set(currentMedia.map((id) => id.toHexString()));
    if (media.some((id) => !currentIds.has(id))) throw new ApiError(422, "INVALID_GALLERY");
    const retained = new Set(media);
    await Profile.updateOne(
      { _id: ownerId, revision },
      { $set: { media }, $inc: { revision: 1 } },
      { session, runValidators: true },
    );
    await queueRemoval(
      ownerId,
      "gallery",
      currentMedia.filter((id) => !retained.has(id.toHexString())),
      clock.now(),
      session,
    );
    return readSnapshot(ownerId, session, storage, constants);
  });
}

export async function submitProfile(ownerId: string, revision: number, constants: Constants) {
  return mongoose.connection.transaction(async (session) => {
    const user = await lockAccountActor(ownerId, session, constants.account, "member");
    const existing = await ProfileReview.findOne(
      { profileId: ownerId, submittedRevision: revision },
      null,
      {
        session,
      },
    ).lean();
    if (existing) return presentReview(existing);

    const draft = await loadEditableDraft(ownerId, revision, session);
    const { profile, review } = draft;
    const now = clock.now();
    if (!profile) throw new ApiError(422, "PROFILE_INCOMPLETE");
    await validateSubmission(profile, user.dateOfBirth, now, session, constants.profile);
    const selfieId = draftSelfie(draft);
    if (!selfieId) throw new ApiError(422, "VERIFICATION_SELFIE_REQUIRED");
    const selfie = await MediaAsset.updateOne(
      {
        ...attachedSelfie(ownerId, selfieId),
        deleteAfter: { $gt: now },
      },
      { $unset: { deleteAfter: 1 } },
      { session },
    );
    if (!selfie.matchedCount) throw new ApiError(422, "VERIFICATION_SELFIE_REQUIRED");

    const newReview = new ProfileReview({
      profileId: ownerId,
      submittedRevision: revision,
      status: "pending",
      verificationSelfieId: selfieId,
      submittedAt: now,
    });
    await newReview.save({ session });
    await Profile.updateOne(
      { _id: ownerId, revision },
      { $set: { currentReviewId: newReview._id }, $inc: { revision: 1 } },
      { session },
    );
    await Users.updateOne(
      { _id: user._id },
      { $set: { status: "pending" }, $currentDate: { updatedAt: true } },
      { session },
    );
    if (review) {
      await queueRemoval(ownerId, "selfie", [review.verificationSelfieId], now, session);
    }
    return presentReview(newReview.toObject());
  });
}
