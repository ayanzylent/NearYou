import mongoose, { type ClientSession, Types } from "mongoose";
import { Check } from "typebox/value";
import { MediaAsset } from "../../db/models/media-asset.model.js";
import { type IProfile, Profile } from "../../db/models/profile.model.js";
import { type IProfileReview, ProfileReview } from "../../db/models/profile-review.model.js";
import { type AuthenticatedUser, Users } from "../../db/models/user.model.js";
import { clock } from "../../lib/clock.js";
import { ApiError } from "../../lib/http.js";
import {
  adultMemberAge,
  signProfilePhotos,
  validateBirthDate,
} from "../../lib/member-eligibility.js";
import { type MediaStore, signMediaView } from "../../lib/storage.js";
import { lockAccountActor } from "../../middleware/permissions.middleware.js";
import type { Constants } from "../../plugins/constants.plugin.js";
import { createProfilePreferences } from "../../schemas/profile.js";
import type { ReviewDecision } from "./profile-review.schema.js";

type ReviewSummarySource = Pick<
  IProfileReview,
  "submittedRevision" | "status" | "submittedAt" | "decidedAt" | "reason"
> & { _id: Types.ObjectId };

export function presentReview(review: ReviewSummarySource) {
  return {
    id: review._id.toHexString(),
    submittedRevision: review.submittedRevision,
    status: review.status,
    submittedAt: review.submittedAt.toISOString(),
    decidedAt: review.decidedAt?.toISOString(),
    reason: review.reason ?? undefined,
  };
}

export async function readMemberReviewStatus(
  user: Pick<AuthenticatedUser, "_id" | "dateOfBirth">,
  now: Date,
  session: ClientSession,
  constants: Pick<Constants, "profile" | "profileReview">,
) {
  const profileId = user._id.toHexString();
  const profile = await Profile.findById(profileId, { currentReviewId: 1 }, { session }).lean();
  if (!profile?.currentReviewId) return "active";
  const review = await ProfileReview.findOne(
    { _id: profile.currentReviewId, profileId },
    { status: 1 },
    { session },
  ).lean();
  if (!review || !constants.profileReview.reviewStates.includes(review.status)) return null;
  if (
    review.status === "approved" &&
    adultMemberAge(user.dateOfBirth, now, constants.profile) === undefined
  ) {
    return null;
  }
  return review.status;
}

export function hasPreferences(
  preferences: IProfile["preferences"],
  profile: Constants["profile"],
) {
  return (
    preferences != null &&
    Check(createProfilePreferences(profile), preferences) &&
    preferences.ageRange.min <= preferences.ageRange.max
  );
}

export function attachedPhoto(ownerId: string, kind: "profile" | "gallery") {
  return { ownerId, kind, state: "attached" } as const;
}

export function attachedSelfie(ownerId: string, id: Types.ObjectId) {
  return { _id: id, ownerId, kind: "selfie", state: "attached" } as const;
}

export async function validateSubmission(
  profile: IProfile,
  dateOfBirth: string | undefined,
  now: Date,
  session: ClientSession,
  settings: Constants["profile"],
) {
  validateBirthDate(dateOfBirth, now, settings);
  const gallery = profile.media ?? [];
  if (
    !settings.genders.some((gender) => gender === profile.gender) ||
    !hasPreferences(profile.preferences, settings) ||
    !profile.profilePicture ||
    gallery.length > settings.maxGalleryImages
  ) {
    throw new ApiError(422, "PROFILE_INCOMPLETE");
  }
  const hasProfilePhoto = await MediaAsset.exists({
    _id: profile.profilePicture,
    ...attachedPhoto(profile._id, "profile"),
  }).session(session);
  const galleryCount = gallery.length
    ? await MediaAsset.countDocuments({
        _id: { $in: gallery },
        ...attachedPhoto(profile._id, "gallery"),
      }).session(session)
    : 0;
  if (!hasProfilePhoto || galleryCount !== gallery.length) {
    throw new ApiError(422, "PROFILE_INCOMPLETE");
  }
}

export async function listPendingReviews(count: number, storage: MediaStore, cursor?: string) {
  const anchor = cursor ? await ProfileReview.findById(cursor).lean() : null;
  if (cursor && !anchor) throw new ApiError(400, "INVALID_CURSOR");
  const reviews = await ProfileReview.find({
    status: "pending",
    ...(anchor && {
      $or: [
        { submittedAt: { $gt: anchor.submittedAt } },
        { submittedAt: anchor.submittedAt, _id: { $gt: anchor._id } },
      ],
    }),
  })
    .sort({ submittedAt: 1, _id: 1 })
    .limit(count + 1)
    .lean();
  const page = reviews.slice(0, count);
  const profileIds = [...new Set(page.map((review) => review.profileId))];
  const objectIds = profileIds.flatMap((id) =>
    Types.ObjectId.isValid(id) ? [new Types.ObjectId(id)] : [],
  );
  const [users, profiles] = await Promise.all([
    objectIds.length
      ? Users.find({ _id: { $in: objectIds } }, { projection: { _id: 1, name: 1 } }).toArray()
      : [],
    profileIds.length
      ? Profile.find({ _id: { $in: profileIds } }, { _id: 1, profilePicture: 1 }).lean()
      : [],
  ]);
  const userNameById = new Map(users.map((user) => [user._id.toHexString(), user.name] as const));
  const profileById = new Map(profiles.map((profile) => [profile._id, profile] as const));
  const signedPhotos = await signProfilePhotos(
    profiles.map((profile) => ({ id: profile._id, profilePicture: profile.profilePicture })),
    storage,
  );
  return {
    items: page.map((review) => {
      const profile = profileById.get(review.profileId);
      const signed = signedPhotos.get(review.profileId);
      const photoId = profile?.profilePicture?.toHexString();
      return {
        review: presentReview(review),
        profileId: review.profileId,
        name: userNameById.get(review.profileId),
        profilePicture: photoId && signed ? { id: photoId, ...signed } : undefined,
      };
    }),
    nextCursor: reviews.length > count ? page.at(-1)?._id.toHexString() : undefined,
  };
}

export async function countPendingReviews() {
  const pending = await ProfileReview.countDocuments({ status: "pending" });
  return { pending };
}

export async function getReviewDetails(id: string, storage: MediaStore) {
  const { review, profile, user, attachedAssets } = await mongoose.connection.transaction(
    async (session) => {
      const review = await ProfileReview.findById(id, null, { session }).lean();
      if (!review) throw new ApiError(404, "REVIEW_NOT_FOUND");
      const profile =
        review.status === "pending"
          ? await Profile.findOne({ _id: review.profileId, currentReviewId: review._id }, null, {
              session,
            }).lean()
          : null;
      const candidateIds = profile
        ? [
            ...(profile.profilePicture ? [profile.profilePicture] : []),
            ...(profile.media ?? []),
            ...(review.verificationSelfieId ? [review.verificationSelfieId] : []),
          ]
        : [];
      const [user, attachedAssets] = await Promise.all([
        profile
          ? Users.findOne(
              { _id: new Types.ObjectId(review.profileId) },
              {
                projection: { name: 1 },
                session,
              },
            )
          : null,
        candidateIds.length
          ? MediaAsset.find(
              { _id: { $in: candidateIds }, ownerId: review.profileId, state: "attached" },
              { _id: 1, kind: 1 },
              { session },
            ).lean()
          : [],
      ]);
      return { review, profile, user, attachedAssets };
    },
  );
  const now = clock.now();
  const attachedByKind = new Map(
    attachedAssets.map((asset) => [asset._id.toHexString(), asset.kind] as const),
  );
  const profilePictureId = profile?.profilePicture ?? undefined;
  const hasProfilePicture =
    Boolean(profilePictureId) &&
    attachedByKind.get(profilePictureId?.toHexString() ?? "") === "profile";
  const galleryIds = (profile?.media ?? []).filter(
    (image) => attachedByKind.get(image.toHexString()) === "gallery",
  );
  const selfieId = profile ? review.verificationSelfieId : undefined;
  const hasVerificationSelfie =
    Boolean(selfieId) && attachedByKind.get(selfieId?.toHexString() ?? "") === "selfie";
  const [profilePicture, media, verificationSelfie] = await Promise.all([
    hasProfilePicture && profilePictureId
      ? signMediaView(storage, profilePictureId, "profile", now)
      : undefined,
    Promise.all(galleryIds.map((image) => signMediaView(storage, image, "gallery", now))),
    hasVerificationSelfie && selfieId ? signMediaView(storage, selfieId, "selfie", now) : undefined,
  ]);
  return {
    review: presentReview(review),
    profileId: review.profileId,
    name: user?.name,
    gender: profile?.gender ?? undefined,
    preferences: profile?.preferences ?? undefined,
    bio: profile?.bio ?? undefined,
    interests: profile?.interests,
    relationshipIntention: profile?.relationshipIntention ?? undefined,
    profilePicture,
    media,
    verificationSelfie,
  };
}

export async function decideReview(
  id: string,
  actorId: string,
  decision: ReviewDecision,
  { account, profile: profileSettings }: Pick<Constants, "account" | "profile">,
) {
  const { status } = decision;
  const reason = decision.reason?.trim();
  if (status === "changes_requested" && !reason) {
    throw new ApiError(422, "REVIEW_REASON_REQUIRED");
  }

  const review = await mongoose.connection.transaction(async (session) => {
    await lockAccountActor(actorId, session, account, "staff", "admin");
    const current = await ProfileReview.findById(id, null, { session }).lean();
    if (!current) throw new ApiError(404, "REVIEW_NOT_FOUND");
    if (current.profileId === actorId) throw new ApiError(403, "SELF_REVIEW_FORBIDDEN");
    const profile = await Profile.findOne({
      _id: current.profileId,
      currentReviewId: current._id,
    })
      .session(session)
      .lean();
    if (!profile || current.status !== "pending") throw new ApiError(409, "REVIEW_NOT_PENDING");
    // Serialize the decision with moderation and role changes, even for a restricted member.
    const member = await Users.findOneAndUpdate(
      { _id: new Types.ObjectId(current.profileId) },
      { $inc: { onboardingMutationVersion: 1 } },
      { session, returnDocument: "after" },
    );
    if (!member) throw new ApiError(404, "USER_NOT_FOUND");
    const now = clock.now();
    if (status === "approved") {
      await validateSubmission(profile, member.dateOfBirth, now, session, profileSettings);
      if (!current.verificationSelfieId) throw new ApiError(422, "VERIFICATION_SELFIE_REQUIRED");
      const selfie = await MediaAsset.updateOne(
        {
          ...attachedSelfie(current.profileId, current.verificationSelfieId),
          $or: [{ deleteAfter: { $exists: false } }, { deleteAfter: { $gt: now } }],
        },
        { $unset: { deleteAfter: 1 } },
        { session },
      );
      if (!selfie.matchedCount) throw new ApiError(422, "VERIFICATION_SELFIE_REQUIRED");
    }
    const decided = await ProfileReview.findOneAndUpdate(
      { _id: current._id, status: "pending" },
      { $set: { status, reason, reviewedByUserId: actorId, decidedAt: now } },
      { session, runValidators: true, returnDocument: "after" },
    ).lean();
    if (!decided) throw new ApiError(409, "REVIEW_NOT_PENDING");
    if (
      member.role === "member" &&
      account.unrestrictedMemberStates.some((state) => state === (member.status ?? "active"))
    ) {
      await Users.updateOne(
        { _id: member._id },
        { $set: { status }, $currentDate: { updatedAt: true } },
        { session },
      );
    }
    return decided;
  });
  return presentReview(review);
}
