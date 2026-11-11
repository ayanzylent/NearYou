import mongoose from "mongoose";
import { mediaSchema } from "./media-asset.model.js";
import { profileSchema } from "./profile.model.js";
import { reviewSchema } from "./profile-review.model.js";

export const models = {
  Profile: mongoose.model("Profile", profileSchema),
  Review: mongoose.model("ProfileReview", reviewSchema),
  Media: mongoose.model("MediaAsset", mediaSchema),
};

export type Models = typeof models;
