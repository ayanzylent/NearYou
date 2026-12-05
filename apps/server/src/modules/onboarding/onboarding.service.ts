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
import type { Constants } from "../../plugins/constants.plugin.js";
import { claimReadyAssets, queueAssetRemovals } from "../media/media.service.js";
import {
  attachedPhoto,
  attachedSelfie,
  hasPreferences,
  presentReview,
  validateSubmission,
} from "../profile-review/profile-review.service.js";
import type { DetailsInput, OnboardingStep, PhotosInput } from "./onboarding.schema.js";

type Draft = Awaited<ReturnType<typeof loadDraft>>;
type ReviewStatus = NonNullable<Draft["review"]>["status"];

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

export async function savePhotos(
  ownerId: string,
  revision: number,
  input: PhotosInput,
  storage: MediaStore,
  constants: Constants,
) {
  return mongoose.connection.transaction(async (session) => {
    await lockAccountActor(ownerId, session, constants.account, "member");
    const { profile } = await loadEditableDraft(ownerId, revision, session);
    if (!profile) throw new ApiError(409, "DETAILS_REQUIRED");

    const now = clock.now();
    const requestedProfileId = new Types.ObjectId(input.profilePicture);
    const currentProfileId = profile.profilePicture ?? undefined;
    if (currentProfileId?.equals(requestedProfileId)) {
      const exists = await MediaAsset.exists({
        _id: requestedProfileId,
        ...attachedPhoto(ownerId, "profile"),
      }).session(session);
      if (!exists) throw new ApiError(422, "INVALID_MEDIA");
    } else {
      const claimed = await claimReadyAssets(ownerId, "profile", [requestedProfileId], session);
      if (!claimed) throw new ApiError(422, "INVALID_MEDIA");
      if (currentProfileId) {
        await queueAssetRemovals(ownerId, "profile", [currentProfileId], now, session);
      }
    }

    const currentMedia = profile.media ?? [];
    const currentById = new Map(currentMedia.map((id) => [id.toHexString(), id] as const));
    const retainedIds: Types.ObjectId[] = [];
    const newGalleryIds: Types.ObjectId[] = [];
    const requestedSet = new Set(input.media);

    for (const id of input.media) {
      const existing = currentById.get(id);
      if (existing) retainedIds.push(existing);
      else newGalleryIds.push(new Types.ObjectId(id));
    }

    if (retainedIds.length > 0) {
      const attachedCount = await MediaAsset.countDocuments({
        _id: { $in: retainedIds },
        ...attachedPhoto(ownerId, "gallery"),
      }).session(session);
      if (attachedCount !== retainedIds.length) throw new ApiError(422, "INVALID_MEDIA");
    }
    if (newGalleryIds.length > 0) {
      const claimed = await claimReadyAssets(ownerId, "gallery", newGalleryIds, session);
      if (!claimed) throw new ApiError(422, "INVALID_MEDIA");
    }

    const removedGalleryIds = currentMedia.filter((id) => !requestedSet.has(id.toHexString()));
    await queueAssetRemovals(ownerId, "gallery", removedGalleryIds, now, session);

    const nextMediaIds = input.media.map((id) => new Types.ObjectId(id));
    await Profile.updateOne(
      { _id: ownerId, revision },
      {
        $set: { profilePicture: requestedProfileId, media: nextMediaIds },
        $inc: { revision: 1 },
      },
      { session, runValidators: true },
    );

    return readSnapshot(ownerId, session, storage, constants);
  });
}

export async function submitProfile(
  ownerId: string,
  revision: number,
  constants: Constants,
  verificationSelfieId?: string,
) {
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

    const currentDraftSelfie = draftSelfie(draft);
    let selfieId: Types.ObjectId;
    if (verificationSelfieId) {
      const requestedId = new Types.ObjectId(verificationSelfieId);
      if (currentDraftSelfie?.equals(requestedId)) {
        const selfie = await MediaAsset.updateOne(
          {
            ...attachedSelfie(ownerId, requestedId),
            deleteAfter: { $gt: now },
          },
          { $unset: { deleteAfter: 1 } },
          { session },
        );
        if (!selfie.matchedCount) throw new ApiError(422, "VERIFICATION_SELFIE_REQUIRED");
      } else {
        const claimed = await claimReadyAssets(ownerId, "selfie", [requestedId], session);
        if (!claimed) throw new ApiError(422, "VERIFICATION_SELFIE_REQUIRED");
        if (currentDraftSelfie) {
          await queueAssetRemovals(ownerId, "selfie", [currentDraftSelfie], now, session);
        }
      }
      selfieId = requestedId;
    } else {
      if (!currentDraftSelfie) throw new ApiError(422, "VERIFICATION_SELFIE_REQUIRED");
      const selfie = await MediaAsset.updateOne(
        {
          ...attachedSelfie(ownerId, currentDraftSelfie),
          deleteAfter: { $gt: now },
        },
        { $unset: { deleteAfter: 1 } },
        { session },
      );
      if (!selfie.matchedCount) throw new ApiError(422, "VERIFICATION_SELFIE_REQUIRED");
      selfieId = currentDraftSelfie;
    }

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
      {
        $set: { currentReviewId: newReview._id, verificationSelfieId: selfieId },
        $inc: { revision: 1 },
      },
      { session },
    );
    await Users.updateOne(
      { _id: user._id },
      { $set: { status: "pending" }, $currentDate: { updatedAt: true } },
      { session },
    );
    if (review && !review.verificationSelfieId.equals(selfieId)) {
      await queueAssetRemovals(ownerId, "selfie", [review.verificationSelfieId], now, session);
    }
    return presentReview(newReview.toObject());
  });
}
