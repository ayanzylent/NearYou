import { Schema } from "mongoose";
import { genders, intentions, maxGalleryImages } from "../../constants/domain.js";

const objectId = Schema.Types.ObjectId;
const ageRangeSchema = new Schema(
  {
    min: { type: Number, required: true, min: 18, max: 100 },
    max: { type: Number, required: true, min: 18, max: 100 },
  },
  { _id: false },
);
const preferencesSchema = new Schema(
  {
    genders: { type: [String], enum: genders, required: true },
    ageRange: { type: ageRangeSchema, required: true },
  },
  { _id: false },
);

export const profileSchema = new Schema(
  {
    _id: { type: String, required: true },
    gender: { type: String, enum: genders },
    preferences: preferencesSchema,
    bio: String,
    interests: { type: [String], required: true, default: [] },
    relationshipIntention: { type: String, enum: intentions },
    profilePicture: objectId,
    media: {
      type: [objectId],
      required: true,
      default: [],
      validate: (ids: unknown[]) => ids.length <= maxGalleryImages,
    },
    verificationSelfieId: objectId,
    revision: { type: Number, required: true, default: 1 },
    currentReviewId: objectId,
  },
  { collection: "profiles", versionKey: false, timestamps: true },
);
