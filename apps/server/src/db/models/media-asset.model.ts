import { type Model, model, Schema } from "mongoose";
import type { Constants, MediaKind } from "../../plugins/constants.plugin.js";

export interface IMediaAsset {
  ownerId: string;
  kind: MediaKind;
  objectKey: string;
  contentType: string;
  sizeBytes: number;
  state: Constants["media"]["mediaStates"][number];
  createdAt: Date;
  deleteAfter?: Date | null;
}

export let MediaAsset: Model<IMediaAsset>;

export function initializeMediaAssetModel({
  mediaKinds,
  mediaStates,
}: Pick<Constants["media"], "mediaKinds" | "mediaStates">) {
  if (MediaAsset) return MediaAsset;

  const mediaSchema = new Schema<IMediaAsset>(
    {
      ownerId: { type: String, required: true },
      kind: { type: String, enum: mediaKinds, required: true },
      objectKey: { type: String, required: true, unique: true },
      contentType: { type: String, required: true },
      sizeBytes: { type: Number, required: true },
      state: { type: String, enum: mediaStates, required: true },
      createdAt: { type: Date, required: false },
      deleteAfter: Date,
    },
    { collection: "media_assets", versionKey: false },
  );
  mediaSchema.index({ ownerId: 1 });
  mediaSchema.index({ state: 1, deleteAfter: 1 });

  MediaAsset = model<IMediaAsset>("MediaAsset", mediaSchema);
  return MediaAsset;
}
