import { type Model, model, Schema, type Types } from "mongoose";
import type { Constants, ImageContentType, UploadSlot } from "../../plugins/constants.plugin.js";

export type MediaUploadFailure = Constants["media"]["uploadFailures"][number];

export interface IMediaUpload {
  ownerId: string;
  requestId: string;
  revision: number;
  slot: UploadSlot;
  replace?: string;
  contentType: ImageContentType;
  sizeBytes: number;
  assetId: Types.ObjectId;
  objectKey: string;
  createdAt: Date;
  putExpiresAt: Date;
  completeBy: Date;
  state: Constants["media"]["uploadStates"][number];
  etag?: string;
  committedRevision?: number;
  failure?: MediaUploadFailure;
  terminalAt?: Date;
  objectDeletedAt?: Date;
  retireAt?: Date;
}

export let MediaUpload: Model<IMediaUpload>;

export function initializeMediaUploadModel({
  imageContentTypes,
  uploadFailures,
  uploadSlots,
  uploadStates,
}: Pick<
  Constants["media"],
  "imageContentTypes" | "uploadFailures" | "uploadSlots" | "uploadStates"
>) {
  if (MediaUpload) return MediaUpload;

  const schema = new Schema<IMediaUpload>(
    {
      ownerId: { type: String, required: true },
      requestId: { type: String, required: true },
      revision: { type: Number, required: true },
      slot: { type: String, enum: uploadSlots, required: true },
      replace: String,
      contentType: { type: String, enum: imageContentTypes, required: true },
      sizeBytes: { type: Number, required: true },
      assetId: { type: Schema.Types.ObjectId, required: true },
      objectKey: { type: String, required: true },
      createdAt: { type: Date, required: true },
      putExpiresAt: { type: Date, required: true },
      completeBy: { type: Date, required: true },
      state: { type: String, enum: uploadStates, required: true },
      etag: String,
      committedRevision: Number,
      failure: { type: String, enum: uploadFailures },
      terminalAt: Date,
      objectDeletedAt: Date,
      retireAt: Date,
    },
    { collection: "media_uploads", versionKey: false },
  );
  schema.index({ ownerId: 1, requestId: 1 }, { unique: true });
  schema.index({ ownerId: 1, createdAt: 1 });
  schema.index({ state: 1, completeBy: 1 });
  schema.index({ state: 1, objectDeletedAt: 1, putExpiresAt: 1 });
  schema.index({ retireAt: 1 }, { expireAfterSeconds: 0 });

  MediaUpload = model<IMediaUpload>("MediaUpload", schema);
  return MediaUpload;
}
