import type { FastifyBaseLogger } from "fastify";
import mongoose from "mongoose";
import { MediaAsset } from "../db/models/media-asset.model.js";
import { MediaUpload } from "../db/models/media-upload.model.js";
import { Profile } from "../db/models/profile.model.js";
import { clock } from "../lib/clock.js";
import type { MediaStore } from "../lib/storage.js";
import type { Constants } from "../plugins/constants.plugin.js";

async function cleanAssets(
  storage: MediaStore,
  logger: FastifyBaseLogger,
  media: Constants["media"],
) {
  const now = clock.now();
  const due = await MediaAsset.find({
    state: { $in: ["uploading", "attached", "delete_pending"] },
    deleteAfter: { $lte: now },
  })
    .sort({ deleteAfter: 1 })
    .limit(media.cleanupBatchSize)
    .lean();

  for (const asset of due) {
    if (asset.state !== "delete_pending") {
      const queued = await mongoose.connection.transaction(async (session) => {
        const marked = await MediaAsset.updateOne(
          { _id: asset._id, state: asset.state, deleteAfter: { $lte: now } },
          { $set: { state: "delete_pending" } },
          { session },
        );
        if (!marked.matchedCount) return false;
        if (asset.state === "attached" && asset.kind === "verification_selfie") {
          await Profile.updateOne(
            { _id: asset.ownerId, verificationSelfieId: asset._id },
            { $unset: { verificationSelfieId: 1 }, $inc: { revision: 1 } },
            { session },
          );
        }
        return true;
      });
      if (!queued) continue;
    }
    const pending = { _id: asset._id, state: "delete_pending" } as const;
    try {
      await storage.delete(asset.objectKey);
    } catch {
      logger.warn({ assetId: asset._id.toHexString() }, "Media removal will be retried");
      await MediaAsset.updateOne(pending, {
        $set: { deleteAfter: new Date(clock.now().getTime() + media.cleanupInterval) },
      });
      continue;
    }
    await MediaAsset.updateOne(pending, {
      $set: { state: "deleted" },
      $unset: { deleteAfter: 1 },
    });
  }
}

async function cleanAbandonedUploads(
  storage: MediaStore,
  logger: FastifyBaseLogger,
  media: Constants["media"],
) {
  const now = clock.now();
  await MediaUpload.updateMany(
    { state: "reserved", completeBy: { $lte: now } },
    { $set: { state: "expired", terminalAt: now } },
  );
  const due = await MediaUpload.find({
    objectDeletedAt: { $exists: false },
    $or: [
      { state: "failed" },
      { state: { $in: ["expired", "cancelled"] }, putExpiresAt: { $lte: now } },
    ],
  })
    .sort({ putExpiresAt: 1 })
    .limit(media.cleanupBatchSize)
    .lean();

  for (const upload of due) {
    const uploadId = upload._id.toHexString();
    try {
      await storage.delete(upload.objectKey);
    } catch {
      logger.warn({ uploadId }, "Abandoned upload removal will be retried");
      continue;
    }
    const deletedAt = clock.now();
    const terminalAt = upload.terminalAt ?? deletedAt;
    await MediaUpload.updateOne(
      { _id: upload._id, objectDeletedAt: { $exists: false } },
      {
        $set: {
          objectDeletedAt: deletedAt,
          retireAt: new Date(
            Math.max(deletedAt.getTime(), terminalAt.getTime() + media.reservationRetention),
          ),
        },
      },
    );
    logger.info({ uploadId }, "Abandoned upload removed");
  }
}

export async function cleanMedia(
  storage: MediaStore,
  logger: FastifyBaseLogger,
  media: Constants["media"],
) {
  const results = await Promise.allSettled([
    cleanAssets(storage, logger, media),
    cleanAbandonedUploads(storage, logger, media),
  ]);
  const failure = results.find((result) => result.status === "rejected");
  if (failure) throw failure.reason;
}

export function startMediaCleanup(
  storage: MediaStore,
  logger: FastifyBaseLogger,
  media: Constants["media"],
) {
  let running: Promise<void> | undefined;
  const run = () => {
    if (running) return;
    running = cleanMedia(storage, logger, media)
      .catch(() => logger.error("Media cleanup failed and will be retried"))
      .finally(() => {
        running = undefined;
      });
  };
  const interval = setInterval(run, media.cleanupInterval);
  interval.unref();
  run();
  return async () => {
    clearInterval(interval);
    await running;
  };
}
