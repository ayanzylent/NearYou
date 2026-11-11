import { Schema } from "mongoose";
import { mediaKinds, mediaStates } from "../../constants/domain.js";

export const mediaSchema = new Schema(
  {
    ownerId: { type: String, required: true },
    kind: { type: String, enum: mediaKinds, required: true },
    objectKey: { type: String, required: true, unique: true },
    contentType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    state: { type: String, enum: mediaStates, required: true },
    createdAt: { type: Date, required: true },
    deleteAfter: Date,
  },
  { collection: "media_assets", versionKey: false },
);
mediaSchema.index({ ownerId: 1 });
mediaSchema.index({ state: 1, deleteAfter: 1 });
