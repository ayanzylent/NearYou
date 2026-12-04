import type { FastifyBaseLogger } from "fastify";
import mongoose, { type ClientSession, Types } from "mongoose";
import { MediaAsset, type MediaRejectionReason } from "../../db/models/media-asset.model.js";
import { clock } from "../../lib/clock.js";
import { ApiError } from "../../lib/http.js";
import { inspectImageHeader } from "../../lib/image.js";
import { type HeaderObject, type MediaStore, mediaObjectKey } from "../../lib/storage.js";
import { lockAccountActor } from "../../middleware/permissions.middleware.js";
import type { Constants } from "../../plugins/constants.plugin.js";
import { attachUpload, loadUploadDraft, readSnapshot } from "../onboarding/onboarding.service.js";
import type { ReserveUploadInput } from "./media.schema.js";

const rejectionStatuses = {
  IMAGE_TOO_LARGE: 413,
  UNSUPPORTED_IMAGE: 415,
  INVALID_IMAGE: 422,
  MEDIA_UNAVAILABLE: 503,
} satisfies Record<MediaRejectionReason, number>;

export async function reserveMediaUpload(
  ownerId: string,
  revision: number,
  input: ReserveUploadInput,
  storage: MediaStore,
  uploadsEnabled: boolean,
  constants: Constants,
) {
  const { media, account } = constants;
  if (input.sizeBytes > media.maxImageBytes) throw new ApiError(413, "IMAGE_TOO_LARGE");
  const requestId = input.requestId.toLowerCase();
  const reservation = await mongoose.connection.transaction(async (session) => {
    await lockAccountActor(ownerId, session, account, "member");
    const existing = await MediaAsset.findOne({ ownerId, requestId }, null, { session }).lean();
    const now = clock.now();
    if (existing) {
      if (
        existing.revision !== revision ||
        existing.kind !== input.slot ||
        existing.replace !== input.replace ||
        existing.contentType !== input.contentType ||
        existing.sizeBytes !== input.sizeBytes
      ) {
        throw new ApiError(409, "UPLOAD_REQUEST_CONFLICT");
      }
      if (existing.uploadExpiredAt <= now) throw new ApiError(410, "UPLOAD_EXPIRED");
      if (media.terminalMediaStates.some((state) => state === existing.state)) {
        throw new ApiError(409, "UPLOAD_ALREADY_STARTED");
      }
      await loadUploadDraft(
        { ownerId, revision, slot: existing.kind, replace: existing.replace },
        session,
        constants,
      );
      return { asset: existing, created: false } as const;
    }
    if (!uploadsEnabled) throw new ApiError(503, "UPLOADS_DISABLED");
    await loadUploadDraft(
      { ownerId, revision, slot: input.slot, replace: input.replace },
      session,
      constants,
    );

    const asset = await new MediaAsset({
      _id: new Types.ObjectId(),
      ownerId,
      kind: input.slot,
      requestId,
      revision,
      replace: input.replace,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      createdAt: now,
      uploadExpiredAt: new Date(
        Math.floor(now.getTime() / 1_000) * 1_000 + media.mediaUploadPutLifetime,
      ),
      state: "reserved",
    }).save({ session });
    return { asset, created: true } as const;
  });

  const { asset, created } = reservation;
  const signed = await storage
    .presignPut({
      key: mediaObjectKey(asset),
      contentType: asset.contentType,
      sizeBytes: asset.sizeBytes,
      createdAt: asset.createdAt,
    })
    .catch((error: unknown) => {
      throw new ApiError(503, "MEDIA_UNAVAILABLE", { cause: error });
    });
  return {
    created,
    data: {
      ...signed,
      uploadId: asset._id.toHexString(),
      uploadExpiredAt: asset.uploadExpiredAt.toISOString(),
    },
  } as const;
}

async function readOwnedAsset(ownerId: string, uploadId: string, session?: ClientSession) {
  const asset = await MediaAsset.findOne({ _id: uploadId, ownerId }, null, { session }).lean();
  if (!asset) throw new ApiError(404, "UPLOAD_NOT_FOUND");
  return asset;
}

type OwnedAsset = Awaited<ReturnType<typeof readOwnedAsset>>;

function uploadRejection(reason: MediaRejectionReason) {
  return new ApiError(
    rejectionStatuses[reason],
    reason === "MEDIA_UNAVAILABLE" ? "UPLOAD_FAILED" : reason,
  );
}

function checkCompletion(
  asset: OwnedAsset,
  revision: number,
  now: Date,
  completionGraceMs: number,
) {
  if (asset.revision !== revision) throw new ApiError(412, "STALE_REVISION");
  if (asset.state === "attached") return;
  if (asset.state === "failed") {
    throw uploadRejection(asset.rejectionReason ?? "MEDIA_UNAVAILABLE");
  }
  if (asset.state !== "reserved") throw new ApiError(410, "UPLOAD_EXPIRED");
  if (asset.uploadExpiredAt.getTime() + completionGraceMs <= now.getTime()) {
    throw new ApiError(410, "UPLOAD_EXPIRED");
  }
}

function validateHeaderObject(
  asset: OwnedAsset,
  header: HeaderObject,
  media: Constants["media"],
): MediaRejectionReason | undefined {
  if (header.sizeBytes > media.maxImageBytes) return "IMAGE_TOO_LARGE";
  if (
    !header.etag ||
    header.sizeBytes !== asset.sizeBytes ||
    header.contentType !== asset.contentType
  ) {
    return "INVALID_IMAGE";
  }
  try {
    inspectImageHeader(header.bytes, asset.contentType, media);
  } catch (error) {
    if (error instanceof ApiError) {
      const reason = media.uploadValidationRejections.find((code) => code === error.code);
      if (reason) return reason;
    }
    return "INVALID_IMAGE";
  }
}

async function attachedResult(
  asset: OwnedAsset,
  session: ClientSession,
  storage: MediaStore,
  constants: Constants,
) {
  return {
    state: "attached",
    assetId: asset._id.toHexString(),
    committedRevision: asset.revision + 1,
    snapshot: await readSnapshot(asset.ownerId, session, storage, constants),
  } as const;
}

export async function completeMediaUpload(
  ownerId: string,
  revision: number,
  uploadId: string,
  storage: MediaStore,
  logger: FastifyBaseLogger,
  constants: Constants,
) {
  const { media, account } = constants;
  const initial = await readOwnedAsset(ownerId, uploadId);
  checkCompletion(initial, revision, clock.now(), media.mediaUploadCompletionGrace);

  const objectKey = mediaObjectKey(initial);
  const header =
    initial.state === "reserved"
      ? await storage
          .readHeader(objectKey, media.maxHeaderInspectionBytes)
          .catch((error: unknown) => {
            throw new ApiError(503, "MEDIA_UNAVAILABLE", { cause: error });
          })
      : null;

  const result = await mongoose.connection.transaction(async (session) => {
    await lockAccountActor(ownerId, session, account, "member");
    const asset = await readOwnedAsset(ownerId, uploadId, session);
    const now = clock.now();
    checkCompletion(asset, revision, now, media.mediaUploadCompletionGrace);
    if (asset.state === "attached") {
      return {
        kind: "attached",
        data: await attachedResult(asset, session, storage, constants),
      } as const;
    }

    const target = { ownerId, revision, slot: asset.kind, replace: asset.replace };
    await loadUploadDraft(target, session, constants);
    if (!header) {
      if (asset.uploadExpiredAt <= now) throw new ApiError(410, "UPLOAD_EXPIRED");
      throw new ApiError(409, "UPLOAD_NOT_RECEIVED");
    }

    const rejectionReason = validateHeaderObject(asset, header, media);
    if (rejectionReason) {
      await MediaAsset.updateOne(
        { _id: asset._id, state: "reserved" },
        { $set: { state: "failed", rejectionReason } },
        { session },
      );
      return { kind: "failed", rejectionReason } as const;
    }

    const deleteAfter =
      asset.kind === "selfie" ? new Date(now.getTime() + media.selfieDraftLifetime) : undefined;
    await MediaAsset.updateOne(
      { _id: asset._id, state: "reserved" },
      {
        $set: { state: "attached", ...(deleteAfter && { deleteAfter }) },
        $unset: { replace: 1 },
      },
      { session },
    );
    await attachUpload(target, asset._id, now, session, constants);
    return {
      kind: "attached",
      event: "attached",
      data: await attachedResult(asset, session, storage, constants),
    } as const;
  });

  if (result.kind === "failed") {
    logger.warn({ uploadId, code: result.rejectionReason }, "Media upload rejected");
    throw uploadRejection(result.rejectionReason);
  }
  if ("event" in result) {
    logger.info({ uploadId, state: result.event }, "Media upload state changed");
  }
  return result.data;
}
