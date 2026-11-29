import type { FastifyBaseLogger } from "fastify";
import mongoose, { type ClientSession, Types } from "mongoose";
import { MediaAsset } from "../../db/models/media-asset.model.js";
import { MediaUpload, type MediaUploadFailure } from "../../db/models/media-upload.model.js";
import { clock } from "../../lib/clock.js";
import { ApiError } from "../../lib/http.js";
import { inspectImageHeader } from "../../lib/image.js";
import type { HeaderObject, MediaStore } from "../../lib/storage.js";
import { lockAccountActor } from "../../middleware/permissions.middleware.js";
import type { Constants } from "../../plugins/constants.plugin.js";
import { attachUpload, loadUploadDraft, readSnapshot } from "../onboarding/onboarding.service.js";
import type { ReserveUploadInput } from "./media.schema.js";

const failureStatuses = {
  IMAGE_TOO_LARGE: 413,
  UNSUPPORTED_IMAGE: 415,
  INVALID_IMAGE: 422,
  MEDIA_UNAVAILABLE: 503,
} satisfies Record<MediaUploadFailure, number>;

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
    const existing = await MediaUpload.findOne({ ownerId, requestId }, null, { session }).lean();
    const now = clock.now();
    if (existing) {
      if (
        existing.revision !== revision ||
        existing.slot !== input.slot ||
        existing.replace !== input.replace ||
        existing.contentType !== input.contentType ||
        existing.sizeBytes !== input.sizeBytes
      ) {
        throw new ApiError(409, "UPLOAD_REQUEST_CONFLICT");
      }
      if (existing.putExpiresAt <= now) throw new ApiError(410, "UPLOAD_EXPIRED");
      if (media.terminalMediaUploadStates.some((state) => state === existing.state)) {
        throw new ApiError(409, "UPLOAD_ALREADY_STARTED");
      }
      await loadUploadDraft(existing, session, constants);
      return { state: "reserved", upload: existing, created: false } as const;
    }
    if (!uploadsEnabled) throw new ApiError(503, "UPLOADS_DISABLED");
    await loadUploadDraft(
      { ownerId, revision, slot: input.slot, replace: input.replace },
      session,
      constants,
    );

    const limitReached = await MediaUpload.findOne(
      { ownerId, createdAt: { $gt: new Date(now.getTime() - media.mediaUploadRateWindow) } },
      { createdAt: 1 },
      { session, sort: { createdAt: -1 }, skip: media.mediaUploadRateLimit - 1 },
    ).lean();
    if (limitReached) {
      const availableAt = limitReached.createdAt.getTime() + media.mediaUploadRateWindow;
      return {
        state: "rate_limited",
        retryAfterSeconds: Math.ceil((availableAt - now.getTime()) / 1_000),
      } as const;
    }

    const assetId = new Types.ObjectId();
    const kind = input.slot === "verification-selfie" ? "verification_selfie" : "profile_photo";
    const extension = media.imageExtensions[input.contentType];
    const upload = await new MediaUpload({
      ...input,
      _id: new Types.ObjectId(),
      requestId,
      ownerId,
      revision,
      assetId,
      objectKey: `${kind}/${assetId.toHexString()}.${extension}`,
      createdAt: now,
      putExpiresAt: new Date(
        Math.floor(now.getTime() / 1_000) * 1_000 + media.mediaUploadPutLifetime,
      ),
      completeBy: new Date(now.getTime() + media.mediaUploadLifetime),
      state: "reserved",
    }).save({ session });
    return { state: "reserved", upload, created: true } as const;
  });
  if (reservation.state === "rate_limited") {
    return { rateLimited: true, retryAfterSeconds: reservation.retryAfterSeconds } as const;
  }

  const { upload, created } = reservation;
  const signed = await storage
    .presignPut({
      key: upload.objectKey,
      contentType: upload.contentType,
      sizeBytes: upload.sizeBytes,
      createdAt: upload.createdAt,
    })
    .catch(() => {
      throw new ApiError(503, "MEDIA_UNAVAILABLE");
    });
  return {
    rateLimited: false,
    created,
    data: {
      ...signed,
      uploadId: upload._id.toHexString(),
      putExpiresAt: upload.putExpiresAt.toISOString(),
      completeBy: upload.completeBy.toISOString(),
    },
  } as const;
}

async function readOwnedUpload(ownerId: string, uploadId: string, session?: ClientSession) {
  const upload = await MediaUpload.findOne({ _id: uploadId, ownerId }, null, { session }).lean();
  if (!upload) throw new ApiError(404, "UPLOAD_NOT_FOUND");
  return upload;
}

type OwnedUpload = Awaited<ReturnType<typeof readOwnedUpload>>;

function uploadFailure(failure: MediaUploadFailure) {
  return new ApiError(
    failureStatuses[failure],
    failure === "MEDIA_UNAVAILABLE" ? "UPLOAD_FAILED" : failure,
  );
}

function checkCompletion(upload: OwnedUpload, revision: number, now: Date) {
  if (upload.revision !== revision) throw new ApiError(412, "STALE_REVISION");
  if (upload.state === "attached") return;
  if (upload.state === "expired" || upload.state === "cancelled" || upload.completeBy <= now) {
    throw new ApiError(410, "UPLOAD_EXPIRED");
  }
  if (upload.state === "failed") throw uploadFailure(upload.failure ?? "MEDIA_UNAVAILABLE");
}

function validateHeaderObject(
  upload: OwnedUpload,
  header: HeaderObject,
  media: Constants["media"],
): MediaUploadFailure | undefined {
  if (header.sizeBytes > media.maxImageBytes) return "IMAGE_TOO_LARGE";
  if (
    !header.etag ||
    header.sizeBytes !== upload.sizeBytes ||
    header.contentType !== upload.contentType
  ) {
    return "INVALID_IMAGE";
  }
  try {
    inspectImageHeader(header.bytes, upload.contentType, media);
  } catch (error) {
    if (error instanceof ApiError) {
      const failure = media.uploadValidationFailures.find((code) => code === error.code);
      if (failure) return failure;
    }
    return "INVALID_IMAGE";
  }
}

async function attachedResult(upload: OwnedUpload, session: ClientSession, constants: Constants) {
  if (upload.committedRevision === undefined) {
    throw new ApiError(503, "MEDIA_UNAVAILABLE");
  }
  return {
    state: "attached",
    assetId: upload.assetId.toHexString(),
    committedRevision: upload.committedRevision,
    snapshot: await readSnapshot(upload.ownerId, session, constants),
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
  const initial = await readOwnedUpload(ownerId, uploadId);
  checkCompletion(initial, revision, clock.now());

  const header =
    initial.state === "reserved"
      ? await storage.readHeader(initial.objectKey, media.maxHeaderInspectionBytes).catch(() => {
          throw new ApiError(503, "MEDIA_UNAVAILABLE");
        })
      : null;

  const result = await mongoose.connection.transaction(async (session) => {
    await lockAccountActor(ownerId, session, account, "member");
    const upload = await readOwnedUpload(ownerId, uploadId, session);
    const now = clock.now();
    checkCompletion(upload, revision, now);
    if (upload.state === "attached") {
      return { kind: "attached", data: await attachedResult(upload, session, constants) } as const;
    }

    await loadUploadDraft(upload, session, constants);
    if (!header) {
      if (upload.putExpiresAt <= now) throw new ApiError(410, "UPLOAD_EXPIRED");
      throw new ApiError(409, "UPLOAD_NOT_RECEIVED");
    }

    const failure = validateHeaderObject(upload, header, media);
    if (failure) {
      await MediaUpload.updateOne(
        { _id: upload._id, state: "reserved" },
        { $set: { state: "failed", failure, terminalAt: now } },
        { session },
      );
      return { kind: "failed", failure } as const;
    }

    const kind = upload.slot === "verification-selfie" ? "verification_selfie" : "profile_photo";
    const deleteAfter =
      kind === "verification_selfie"
        ? new Date(now.getTime() + media.selfieDraftLifetime)
        : undefined;
    await MediaAsset.create(
      [
        {
          _id: upload.assetId,
          ownerId,
          kind,
          objectKey: upload.objectKey,
          contentType: upload.contentType,
          sizeBytes: upload.sizeBytes,
          state: "attached",
          createdAt: now,
          ...(deleteAfter && { deleteAfter }),
        },
      ],
      { session },
    );
    await attachUpload(upload, upload.assetId, now, session, constants);
    const committedRevision = revision + 1;
    await MediaUpload.updateOne(
      { _id: upload._id, state: "reserved" },
      {
        $set: {
          state: "attached",
          etag: header.etag,
          committedRevision,
          terminalAt: now,
          retireAt: new Date(now.getTime() + media.reservationRetention),
        },
      },
      { session },
    );
    return {
      kind: "attached",
      event: "attached",
      data: await attachedResult({ ...upload, committedRevision }, session, constants),
    } as const;
  });

  if (result.kind === "failed") {
    logger.warn({ uploadId, code: result.failure }, "Media upload rejected");
    throw uploadFailure(result.failure);
  }
  if ("event" in result) {
    logger.info({ uploadId, state: result.event }, "Media upload state changed");
  }
  return result.data;
}
