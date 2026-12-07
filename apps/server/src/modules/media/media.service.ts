import type { FastifyBaseLogger } from "fastify";
import mongoose, { type ClientSession, Types } from "mongoose";
import {
  type IMediaAsset,
  MediaAsset,
  type MediaRejectionReason,
} from "../../db/models/media-asset.model.js";
import { clock } from "../../lib/clock.js";
import { ApiError } from "../../lib/http.js";
import { inspectImageHeader } from "../../lib/image.js";
import {
  type HeaderObject,
  type MediaStore,
  mediaObjectKey,
  signMediaView,
} from "../../lib/storage.js";
import { lockAccountWithStatuses } from "../../middleware/permissions.middleware.js";
import type { Constants, MediaKind } from "../../plugins/constants.plugin.js";
import type { ReserveUploadsInput } from "./media.schema.js";

type StoredAsset = IMediaAsset & { _id: Types.ObjectId };

function rejectionCode(reason: MediaRejectionReason) {
  return reason === "MEDIA_UNAVAILABLE" ? "UPLOAD_FAILED" : reason;
}

export async function claimReadyAssets(
  ownerId: string,
  kind: MediaKind,
  ids: readonly Types.ObjectId[],
  session: ClientSession,
  deleteAfter?: Date,
) {
  if (!ids.length) return true;
  const uniqueIds = [...new Map(ids.map((id) => [id.toHexString(), id])).values()];
  const update = deleteAfter
    ? { $set: { state: "attached", deleteAfter } }
    : { $set: { state: "attached" }, $unset: { deleteAfter: 1 } };
  const result = await MediaAsset.updateMany(
    { _id: { $in: uniqueIds }, ownerId, kind, state: "ready" },
    update,
    { session },
  );
  return result.matchedCount === uniqueIds.length;
}

export async function queueAssetRemovals(
  ownerId: string,
  kind: MediaKind,
  ids: readonly Types.ObjectId[],
  now: Date,
  session: ClientSession,
) {
  if (!ids.length) return;
  await MediaAsset.updateMany(
    { _id: { $in: ids }, ownerId, kind, state: "attached" },
    { $set: { state: "delete_pending", deleteAfter: now } },
    { session },
  );
}

export async function reserveMediaUploads(
  ownerId: string,
  input: ReserveUploadsInput,
  storage: MediaStore,
  uploadsEnabled: boolean,
  constants: Constants,
) {
  const { media } = constants;
  const seenRequestIds = new Set<string>();
  const normalized = input.uploads.map((item) => {
    const requestId = item.requestId.toLowerCase();
    if (seenRequestIds.has(requestId)) throw new ApiError(400, "INVALID_REQUEST");
    seenRequestIds.add(requestId);
    if (item.sizeBytes > media.maxImageBytes) throw new ApiError(413, "IMAGE_TOO_LARGE");
    return { ...item, requestId };
  });

  const { assetsInOrder, createdCount } = await mongoose.connection.transaction(async (session) => {
    const actor = await lockAccountWithStatuses(
      ownerId,
      session,
      ["member"],
      media.uploadMemberStates,
    );
    if (
      (actor.status ?? "active") === "approved" &&
      normalized.some((item) => item.kind === "selfie")
    ) {
      throw new ApiError(400, "INVALID_REQUEST");
    }
    const existingAssets = await MediaAsset.find(
      { ownerId, requestId: { $in: [...seenRequestIds] } },
      null,
      { session },
    ).lean();
    const byRequestId = new Map<string, StoredAsset>(
      existingAssets.map((asset) => [asset.requestId, asset] as const),
    );
    const now = clock.now();
    const netNew: typeof normalized = [];

    for (const item of normalized) {
      const existing = byRequestId.get(item.requestId);
      if (existing) {
        if (
          existing.kind !== item.kind ||
          existing.contentType !== item.contentType ||
          existing.sizeBytes !== item.sizeBytes
        ) {
          throw new ApiError(409, "UPLOAD_REQUEST_CONFLICT");
        }
        if (existing.uploadExpiredAt <= now) throw new ApiError(410, "UPLOAD_EXPIRED");
        if (existing.state !== "reserved") throw new ApiError(409, "UPLOAD_ALREADY_STARTED");
      } else {
        netNew.push(item);
      }
    }

    if (netNew.length > 0) {
      if (!uploadsEnabled) throw new ApiError(503, "UPLOADS_DISABLED");
      const activeCount = await MediaAsset.countDocuments(
        { ownerId, state: { $in: ["reserved", "ready"] } },
        { session },
      );
      if (activeCount + netNew.length > media.maxActiveUnattachedUploads) {
        throw new ApiError(409, "UPLOAD_LIMIT_REACHED");
      }
      const uploadExpiredAt = new Date(
        Math.floor(now.getTime() / 1_000) * 1_000 + media.mediaUploadPutLifetime,
      );
      const createdDocs = netNew.map((item) => ({
        _id: new Types.ObjectId(),
        ownerId,
        kind: item.kind,
        requestId: item.requestId,
        contentType: item.contentType,
        sizeBytes: item.sizeBytes,
        createdAt: now,
        uploadExpiredAt,
        state: "reserved" as const,
      }));
      await MediaAsset.insertMany(createdDocs, { session });
      for (const doc of createdDocs) {
        byRequestId.set(doc.requestId, doc);
      }
    }

    return {
      assetsInOrder: normalized.map((item) => {
        const asset = byRequestId.get(item.requestId);
        if (!asset) throw new Error("Reserved asset missing from lookup map");
        return asset;
      }),
      createdCount: netNew.length,
    };
  });

  const uploads = await Promise.all(
    assetsInOrder.map(async (asset) => {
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
        requestId: asset.requestId,
        uploadId: asset._id.toHexString(),
        ...signed,
        uploadExpiredAt: asset.uploadExpiredAt.toISOString(),
      };
    }),
  );

  return { createdCount, uploads };
}

function validateHeaderObject(
  asset: StoredAsset,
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

type CompletionDecision =
  | { kind: "view"; asset: StoredAsset; state: "ready" | "attached"; transitioned?: boolean }
  | { kind: "failed"; asset: StoredAsset; code: string; rejectedReason?: MediaRejectionReason };

export async function completeMediaUploads(
  ownerId: string,
  uploadIds: readonly string[],
  storage: MediaStore,
  logger: FastifyBaseLogger,
  constants: Constants,
) {
  const { media } = constants;
  const initialAssets = await MediaAsset.find({ _id: { $in: uploadIds }, ownerId }).lean();
  if (initialAssets.length !== uploadIds.length) throw new ApiError(404, "UPLOAD_NOT_FOUND");

  const inspectStart = clock.now();
  const toInspect = initialAssets.filter(
    (asset) =>
      asset.state === "reserved" &&
      asset.uploadExpiredAt.getTime() + media.mediaUploadCompletionGrace > inspectStart.getTime(),
  );
  const headerResults = await Promise.allSettled(
    toInspect.map((asset) =>
      storage.readHeader(mediaObjectKey(asset), media.maxHeaderInspectionBytes),
    ),
  );
  if (toInspect.length > 0 && headerResults.every((result) => result.status === "rejected")) {
    const first = headerResults[0];
    throw new ApiError(503, "MEDIA_UNAVAILABLE", {
      cause: first?.status === "rejected" ? first.reason : undefined,
    });
  }
  const headerByAssetId = new Map(
    toInspect.map((asset, index) => [asset._id.toHexString(), headerResults[index]] as const),
  );

  const { decisions, signingTime } = await mongoose.connection.transaction(async (session) => {
    await lockAccountWithStatuses(ownerId, session, ["member"], media.uploadMemberStates);
    const assets = await MediaAsset.find({ _id: { $in: uploadIds }, ownerId }, null, {
      session,
    }).lean();
    if (assets.length !== uploadIds.length) throw new ApiError(404, "UPLOAD_NOT_FOUND");

    const assetById = new Map(assets.map((asset) => [asset._id.toHexString(), asset] as const));
    const now = clock.now();
    const stagedDeleteAfter = new Date(now.getTime() + media.stagedUploadLifetime);
    const decisions: CompletionDecision[] = [];
    const expiredIds: Types.ObjectId[] = [];
    const readyIds: Types.ObjectId[] = [];
    const failedUpdates: Array<{ id: Types.ObjectId; reason: MediaRejectionReason }> = [];

    for (const uploadId of uploadIds) {
      const asset = assetById.get(uploadId);
      if (!asset) throw new ApiError(404, "UPLOAD_NOT_FOUND");

      if (asset.state === "ready" || asset.state === "attached") {
        decisions.push({ kind: "view", asset, state: asset.state });
        continue;
      }
      if (asset.state === "failed") {
        decisions.push({
          kind: "failed",
          asset,
          code: rejectionCode(asset.rejectionReason ?? "MEDIA_UNAVAILABLE"),
        });
        continue;
      }
      if (asset.state !== "reserved") {
        decisions.push({ kind: "failed", asset, code: "UPLOAD_EXPIRED" });
        continue;
      }
      if (asset.uploadExpiredAt.getTime() + media.mediaUploadCompletionGrace <= now.getTime()) {
        expiredIds.push(asset._id);
        decisions.push({ kind: "failed", asset, code: "UPLOAD_EXPIRED" });
        continue;
      }

      const settled = headerByAssetId.get(uploadId);
      if (!settled) {
        if (asset.uploadExpiredAt <= now) {
          expiredIds.push(asset._id);
          decisions.push({ kind: "failed", asset, code: "UPLOAD_EXPIRED" });
        } else {
          decisions.push({ kind: "failed", asset, code: "UPLOAD_NOT_RECEIVED" });
        }
        continue;
      }
      if (settled.status === "rejected") {
        logger.warn({ err: settled.reason, uploadId }, "Media header inspection failed");
        decisions.push({ kind: "failed", asset, code: "MEDIA_UNAVAILABLE" });
        continue;
      }
      const header = settled.value;
      if (!header) {
        if (asset.uploadExpiredAt <= now) {
          expiredIds.push(asset._id);
          decisions.push({ kind: "failed", asset, code: "UPLOAD_EXPIRED" });
        } else {
          decisions.push({ kind: "failed", asset, code: "UPLOAD_NOT_RECEIVED" });
        }
        continue;
      }

      const reason = validateHeaderObject(asset, header, media);
      if (reason) {
        failedUpdates.push({ id: asset._id, reason });
        decisions.push({
          kind: "failed",
          asset,
          code: rejectionCode(reason),
          rejectedReason: reason,
        });
        continue;
      }

      readyIds.push(asset._id);
      decisions.push({ kind: "view", asset, state: "ready", transitioned: true });
    }

    if (expiredIds.length > 0) {
      await MediaAsset.updateMany(
        { _id: { $in: expiredIds }, state: "reserved" },
        { $set: { state: "expired" } },
        { session },
      );
    }
    if (failedUpdates.length > 0) {
      await MediaAsset.bulkWrite(
        failedUpdates.map(({ id, reason }) => ({
          updateOne: {
            filter: { _id: id, state: "reserved" },
            update: { $set: { state: "failed", rejectionReason: reason } },
          },
        })),
        { session },
      );
    }
    if (readyIds.length > 0) {
      await MediaAsset.updateMany(
        { _id: { $in: readyIds }, state: "reserved" },
        { $set: { state: "ready", deleteAfter: stagedDeleteAfter } },
        { session },
      );
    }

    return { decisions, signingTime: now };
  });

  const items = await Promise.all(
    decisions.map(async (decision) => {
      const uploadId = decision.asset._id.toHexString();
      if (decision.kind === "failed") {
        if (decision.rejectedReason) {
          logger.warn({ uploadId, code: decision.rejectedReason }, "Media upload rejected");
        }
        return {
          uploadId,
          kind: decision.asset.kind,
          state: "failed" as const,
          code: decision.code,
        };
      }
      if (decision.transitioned) {
        logger.info({ uploadId, state: "ready" }, "Media upload state changed");
      }
      const view = await signMediaView(
        storage,
        decision.asset._id,
        decision.asset.kind,
        signingTime,
      );
      return {
        uploadId,
        kind: decision.asset.kind,
        state: decision.state,
        view,
      };
    }),
  );

  return { items };
}
