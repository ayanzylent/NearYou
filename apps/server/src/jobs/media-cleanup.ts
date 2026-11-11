import type { FastifyBaseLogger } from "fastify";
import type { Services } from "../types/services.js";

const cleanupInterval = 60_000;

export async function cleanMedia(services: Services, logger: FastifyBaseLogger) {
  const { connection, models } = services.database;
  const now = services.now();
  const due = await models.Media.find({
    state: { $in: ["uploading", "attached", "delete_pending"] },
    deleteAfter: { $lte: now },
  })
    .sort({ deleteAfter: 1 })
    .limit(100)
    .lean();

  for (const asset of due) {
    if (asset.state !== "delete_pending") {
      const queued = await connection.transaction(async (session) => {
        const marked = await models.Media.updateOne(
          { _id: asset._id, state: asset.state, deleteAfter: { $lte: now } },
          { $set: { state: "delete_pending" } },
          { session },
        );
        if (!marked.matchedCount) return false;
        if (asset.state === "attached") {
          await models.Profile.updateOne(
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
      await services.storage.delete(asset.objectKey);
    } catch {
      logger.warn({ assetId: asset._id.toHexString() }, "Media removal will be retried");
      await models.Media.updateOne(pending, {
        $set: { deleteAfter: new Date(services.now().getTime() + cleanupInterval) },
      });
      continue;
    }
    await models.Media.updateOne(pending, {
      $set: { state: "deleted" },
      $unset: { deleteAfter: 1 },
    });
  }
}

export function startMediaCleanup(services: Services, logger: FastifyBaseLogger) {
  let running: Promise<void> | undefined;
  const run = () => {
    if (running) return;
    running = cleanMedia(services, logger)
      .catch(() => logger.error("Media cleanup failed and will be retried"))
      .finally(() => {
        running = undefined;
      });
  };
  const interval = setInterval(run, cleanupInterval);
  interval.unref();
  run();
  return async () => {
    clearInterval(interval);
    await running;
  };
}
