import { type InferSchemaType, Types } from "mongoose";
import type { reviewSchema } from "../../db/models/profile-review.model.js";
import { ApiError } from "../../lib/http.js";
import type { Services } from "../../types/services.js";
import type { ReviewDecision } from "./profile-review.schema.js";

type ReviewSummarySource = Pick<
  InferSchemaType<typeof reviewSchema>,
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

export async function listPendingReviews(services: Services, count: number, cursor?: string) {
  const { Review } = services.database.models;
  const anchor = cursor ? await Review.findById(cursor).lean() : null;
  if (cursor && !anchor) throw new ApiError(400, "INVALID_CURSOR");
  const reviews = await Review.find({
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
  return {
    items: page.map((review) => ({ review: presentReview(review), profileId: review.profileId })),
    nextCursor: reviews.length > count ? page.at(-1)?._id.toHexString() : undefined,
  };
}

export async function getReviewDetails(services: Services, id: string) {
  const { connection, models, users } = services.database;
  const { review, profile, user } = await connection.transaction(async (session) => {
    const review = await models.Review.findById(id, null, { session }).lean();
    if (!review) throw new ApiError(404, "REVIEW_NOT_FOUND");
    const profile =
      review.status === "pending"
        ? await models.Profile.findOne(
            { _id: review.profileId, currentReviewId: review._id },
            null,
            { session },
          ).lean()
        : null;
    const user = profile
      ? await users.findOne(
          { _id: new Types.ObjectId(review.profileId) },
          {
            projection: { name: 1 },
            session,
          },
        )
      : null;
    return { review, profile, user };
  });
  return {
    review: presentReview(review),
    profileId: review.profileId,
    name: user?.name,
    gender: profile?.gender ?? undefined,
    preferences: profile?.preferences ?? undefined,
    bio: profile?.bio ?? undefined,
    interests: profile?.interests,
    relationshipIntention: profile?.relationshipIntention ?? undefined,
    profilePicture: profile?.profilePicture?.toHexString(),
    media: profile?.media.map((image) => image.toHexString()) ?? [],
    verificationSelfieId: profile ? review.verificationSelfieId.toHexString() : undefined,
  };
}

export async function getReviewImage(services: Services, id: string, assetId: string) {
  const { connection, models } = services.database;
  const asset = await connection.transaction(async (session) => {
    const review = await models.Review.findOne({ _id: id, status: "pending" }, null, {
      session,
    }).lean();
    if (!review) return null;
    const profile = await models.Profile.findOne(
      { _id: review.profileId, currentReviewId: id },
      null,
      { session },
    ).lean();
    const inSubmission =
      review.verificationSelfieId.equals(assetId) ||
      profile?.profilePicture?.equals(assetId) ||
      profile?.media.some((image) => image.equals(assetId));
    if (!profile || !inSubmission) return null;
    return models.Media.findOne(
      { _id: assetId, ownerId: review.profileId, state: "attached" },
      null,
      { session },
    ).lean();
  });
  if (!asset) throw new ApiError(404, "IMAGE_NOT_FOUND");
  return asset;
}

export async function decideReview(
  services: Services,
  id: string,
  actorId: string,
  decision: ReviewDecision,
) {
  const { connection, models } = services.database;
  const { status } = decision;
  const reason = decision.reason?.trim();
  if (status === "changes_requested" && !reason) {
    throw new ApiError(422, "REVIEW_REASON_REQUIRED");
  }

  const review = await connection.transaction(async (session) => {
    const current = await models.Review.findById(id, null, { session }).lean();
    if (!current) throw new ApiError(404, "REVIEW_NOT_FOUND");
    if (current.profileId === actorId) throw new ApiError(403, "SELF_REVIEW_FORBIDDEN");
    const profile = await models.Profile.exists({
      _id: current.profileId,
      currentReviewId: current._id,
    }).session(session);
    if (!profile || current.status !== "pending") throw new ApiError(409, "REVIEW_NOT_PENDING");
    const decided = await models.Review.findOneAndUpdate(
      { _id: current._id, status: "pending" },
      { $set: { status, reason, reviewedByUserId: actorId, decidedAt: services.now() } },
      { session, runValidators: true, returnDocument: "after" },
    ).lean();
    if (!decided) throw new ApiError(409, "REVIEW_NOT_PENDING");
    return decided;
  });
  return presentReview(review);
}
