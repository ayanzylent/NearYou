import { type Model, model, Schema, type Types } from "mongoose";
import type { Constants } from "../../plugins/constants.plugin.js";

export interface IProfileReview {
  profileId: string;
  submittedRevision: number;
  status: Constants["profileReview"]["reviewStates"][number];
  verificationSelfieId: Types.ObjectId;
  submittedAt: Date;
  reviewedByUserId?: string | null;
  decidedAt?: Date | null;
  reason?: string | null;
}

export let ProfileReview: Model<IProfileReview>;

export function initializeProfileReviewModel(
  reviewStates: Constants["profileReview"]["reviewStates"],
) {
  if (ProfileReview) return ProfileReview;

  const reviewSchema = new Schema<IProfileReview>(
    {
      profileId: { type: String, required: true },
      submittedRevision: { type: Number, required: true },
      status: { type: String, enum: reviewStates, required: true },
      verificationSelfieId: { type: Schema.Types.ObjectId, required: true },
      submittedAt: { type: Date, required: true },
      reviewedByUserId: String,
      decidedAt: Date,
      reason: String,
    },
    { collection: "profile_reviews", versionKey: false },
  );
  reviewSchema.index({ profileId: 1, submittedRevision: 1 }, { unique: true });
  reviewSchema.index({ status: 1, submittedAt: 1, _id: 1 });

  ProfileReview = model<IProfileReview>("ProfileReview", reviewSchema);
  return ProfileReview;
}
