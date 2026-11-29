import fp from "fastify-plugin";
import { createR2Store, type MediaStore } from "../lib/storage.js";

declare module "fastify" {
  interface FastifyInstance {
    mediaStore: MediaStore;
  }
}

export const storagePlugin = fp(
  async function storagePlugin(app) {
    app.decorate("mediaStore", createR2Store(app.env, app.constants.media));
  },
  { name: "storage", dependencies: ["constants", "env"] },
);
