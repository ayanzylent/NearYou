import type { FastifyBaseLogger } from "fastify";
import mongoose from "mongoose";
import { MediaAsset } from "../db/models/media-asset.model.js";
import { Profile } from "../db/models/profile.model.js";
import { clock } from "../lib/clock.js";
import { type MediaStore, mediaObjectKey } from "../lib/storage.js";
import type { Constants } from "../plugins/constants.plugin.js";

export async function cleanMedia(
  storage: MediaStore,
  logger: FastifyBaseLogger,
  media: Constants["media"],
) {
  const now = clock.now();
  await MediaAsset.updateMany(
    {
      state: "reserved",
      uploadExpiredAt: { $lte: new Date(now.getTime() - media.mediaUploadCompletionGrace) },
    },
    { $set: { state: "expired" } },
  );

  await MediaAsset.updateMany(
    {
      state: "ready",
      deleteAfter: { $lte: now },
    },
    { $set: { state: "delete_pending" } },
  );

  const expiredAttached = await MediaAsset.find({
    state: "attached",
    deleteAfter: { $lte: now },
  })
    .sort({ deleteAfter: 1 })
    .limit(media.cleanupBatchSize)
    .lean();

  for (const asset of expiredAttached) {
    await mongoose.connection.transaction(async (session) => {
      const marked = await MediaAsset.updateOne(
        { _id: asset._id, state: "attached", deleteAfter: { $lte: now } },
        { $set: { state: "delete_pending" } },
        { session },
      );
      if (!marked.matchedCount) return;
      if (asset.kind === "selfie") {
        await Profile.updateOne(
          { _id: asset.ownerId, verificationSelfieId: asset._id },
          { $unset: { verificationSelfieId: 1 }, $inc: { revision: 1 } },
          { session },
        );
      }
    });
  }

  const due = await MediaAsset.find({
    $or: [
      { state: "delete_pending", deleteAfter: { $lte: now } },
      { state: "failed" },
      { state: { $in: ["expired", "cancelled"] }, uploadExpiredAt: { $lte: now } },
    ],
  })
    .sort({ deleteAfter: 1, uploadExpiredAt: 1 })
    .limit(media.cleanupBatchSize)
    .lean();

  for (const asset of due) {
    const assetId = asset._id.toHexString();
    try {
      await storage.delete(mediaObjectKey(asset));
    } catch (error) {
      logger.warn({ err: error, assetId }, "Media removal will be retried");
      if (asset.state === "delete_pending") {
        await MediaAsset.updateOne(
          { _id: asset._id, state: "delete_pending" },
          { $set: { deleteAfter: new Date(clock.now().getTime() + media.cleanupInterval) } },
        );
      }
      continue;
    }
    await MediaAsset.deleteOne({ _id: asset._id, state: asset.state });
    logger.info({ assetId, state: asset.state }, "Media object removed");
  }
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
      .catch((error: unknown) =>
        logger.error({ err: error }, "Media cleanup failed and will be retried"),
      )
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
