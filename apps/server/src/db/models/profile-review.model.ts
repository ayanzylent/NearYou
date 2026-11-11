import { Schema } from "mongoose";
import { reviewStates } from "../../constants/domain.js";

export const reviewSchema = new Schema(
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
