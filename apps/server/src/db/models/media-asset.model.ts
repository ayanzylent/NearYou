import { type Model, model, Schema } from "mongoose";
import type { Constants, ImageContentType, MediaKind } from "../../plugins/constants.plugin.js";

export type MediaRejectionReason = Constants["media"]["uploadRejectionReasons"][number];

export interface IMediaAsset {
  ownerId: string;
  kind: MediaKind;
  requestId: string;
  revision: number;
  replace?: string;
  contentType: ImageContentType;
  sizeBytes: number;
  state: Constants["media"]["mediaStates"][number];
  createdAt: Date;
  uploadExpiredAt: Date;
  rejectionReason?: MediaRejectionReason;
  deleteAfter?: Date | null;
}

export let MediaAsset: Model<IMediaAsset>;

export function initializeMediaAssetModel({
  imageContentTypes,
  mediaKinds,
  mediaStates,
  uploadRejectionReasons,
}: Pick<
  Constants["media"],
  "imageContentTypes" | "mediaKinds" | "mediaStates" | "uploadRejectionReasons"
>) {
  if (MediaAsset) return MediaAsset;

  const mediaSchema = new Schema<IMediaAsset>(
    {
      ownerId: { type: String, required: true },
      kind: { type: String, enum: mediaKinds, required: true },
      requestId: { type: String, required: true },
      revision: { type: Number, required: true },
      replace: String,
      contentType: { type: String, enum: imageContentTypes, required: true },
      sizeBytes: { type: Number, required: true },
      state: { type: String, enum: mediaStates, required: true },
      createdAt: { type: Date, required: true },
      uploadExpiredAt: { type: Date, required: true },
      rejectionReason: { type: String, enum: uploadRejectionReasons },
      deleteAfter: Date,
    },
    { collection: "media_assets", versionKey: false },
  );
  mediaSchema.index({ ownerId: 1, requestId: 1 }, { unique: true });
  mediaSchema.index({ ownerId: 1 });
  mediaSchema.index({ state: 1, deleteAfter: 1 });
  mediaSchema.index({ state: 1, uploadExpiredAt: 1 });

  MediaAsset = model<IMediaAsset>("MediaAsset", mediaSchema);
  return MediaAsset;
}
