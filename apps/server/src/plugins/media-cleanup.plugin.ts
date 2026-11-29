import fp from "fastify-plugin";
import { startMediaCleanup } from "../jobs/media-cleanup.js";

export const mediaCleanupPlugin = fp(
  async function mediaCleanupPlugin(app) {
    app.addHook("onClose", startMediaCleanup(app.mediaStore, app.log, app.constants.media));
  },
  { name: "media-cleanup", dependencies: ["constants", "mongoose", "storage"] },
);
