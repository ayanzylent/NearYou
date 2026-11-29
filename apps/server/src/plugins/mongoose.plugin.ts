import dns from "node:dns";
import fp from "fastify-plugin";
import mongoose from "mongoose";
import {
  ChatMessage,
  initializeChatConversationModel,
  initializeChatInviteModel,
} from "../db/models/chat.model.js";
import { initializeChatReportModel } from "../db/models/chat-report.model.js";
import { initializeMediaAssetModel } from "../db/models/media-asset.model.js";
import { initializeMediaUploadModel } from "../db/models/media-upload.model.js";
import { initializeProfileModel } from "../db/models/profile.model.js";
import { initializeProfileReviewModel } from "../db/models/profile-review.model.js";
import type { Constants } from "./constants.plugin.js";

export function initializeModels({ profile, profileReview, media, chat, chatReports }: Constants) {
  return [
    initializeProfileModel(profile),
    initializeProfileReviewModel(profileReview.reviewStates),
    initializeMediaAssetModel(media),
    initializeMediaUploadModel(media),
    initializeChatConversationModel(chat.connectionStates),
    initializeChatInviteModel(chat.inviteStates),
    ChatMessage,
    initializeChatReportModel(chatReports),
  ];
}

export const mongoosePlugin = fp(
  async function mongoosePlugin(app) {
    if (app.env.NODE_ENV === "development" && app.env.MONGODB_URI.startsWith("mongodb+srv://")) {
      dns.setServers(["1.1.1.1"]);
    }
    await mongoose.connect(app.env.MONGODB_URI);
    app.log.info(
      { host: mongoose.connection.host, db: mongoose.connection.name },
      "Database connected",
    );
    try {
      const models = initializeModels(app.constants);
      await Promise.all(models.map((model) => model.init()));
    } catch (error) {
      await mongoose.connection.close().catch(() => undefined);
      throw error;
    }
    app.addHook("onClose", () => mongoose.connection.close());
  },
  { name: "mongoose", dependencies: ["constants", "env"] },
);
