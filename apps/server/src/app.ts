import cors, { type FastifyCorsOptions } from "@fastify/cors";
import helmet from "@fastify/helmet";
import { fastifySwagger } from "@fastify/swagger";
import { fastifySwaggerUi } from "@fastify/swagger-ui";
import { registerAjvFormats, TypeBoxValidatorCompiler } from "@fastify/type-provider-typebox";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyInstance } from "fastify";
import { registerRoutes } from "./modules/index.js";
import { authPlugin } from "./plugins/auth.plugin.js";
import { constantsPlugin } from "./plugins/constants.plugin.js";
import { envPlugin, parseOriginList } from "./plugins/env.plugin.js";
import { errorHandlerPlugin } from "./plugins/error-handler.plugin.js";
import { loggerOptions } from "./plugins/logger.plugin.js";
import { mediaCleanupPlugin } from "./plugins/media-cleanup.plugin.js";
import { mongoosePlugin } from "./plugins/mongoose.plugin.js";
import { storagePlugin } from "./plugins/storage.plugin.js";

export function createCorsOptions(webOrigins: readonly string[]): FastifyCorsOptions {
  return {
    origin: [...webOrigins],
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  };
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    // Let the MongoDB driver govern connection and model initialization timeouts.
    pluginTimeout: 0,
    logger: loggerOptions,
  });
  registerAjvFormats();
  app.setValidatorCompiler(TypeBoxValidatorCompiler);

  try {
    await app.register(constantsPlugin);
    await app.register(envPlugin);
    const { NODE_ENV, WEB_ORIGIN } = app.env;
    const webOrigins = parseOriginList(WEB_ORIGIN);

    await app.register(errorHandlerPlugin);
    await app.register(websocket, {
      options: { maxPayload: app.constants.chat.socketMaxPayloadBytes, perMessageDeflate: false },
    });
    await app.register(cors, createCorsOptions(webOrigins));
    await app.register(helmet);

    if (NODE_ENV === "development" || NODE_ENV === "test") {
      await app.register(fastifySwagger, {
        openapi: {
          info: { title: app.constants.app.apiTitle, version: "1.0.0" },
          tags: [
            { name: "Health", description: "Liveness and database readiness" },
            { name: "Media", description: "Direct object-storage media uploads" },
            { name: "Onboarding", description: "Member profile setup and submission" },
            { name: "Account", description: "Approved member account details and deletion" },
            { name: "Discovery", description: "Discoverable member feed and photos" },
            { name: "Chat", description: "Member invitations, conversations, and messages" },
            { name: "Reports", description: "Member abuse and message reporting" },
            { name: "Admin Reviews", description: "Staff profile verification queue" },
            { name: "Admin Chat Reports", description: "Staff moderation report queue" },
            { name: "Admin Staff", description: "Admin staff role management" },
            { name: "Admin Moderation", description: "Admin account status controls" },
          ],
        },
      });
      await app.register(fastifySwaggerUi, {
        routePrefix: "/docs",
        uiConfig: { docExpansion: "list", deepLinking: true },
        staticCSP: true,
      });
    }

    await app.register(mongoosePlugin);
    await app.register(authPlugin);
    await app.register(storagePlugin);
    await registerRoutes(app);

    // Close hooks run in reverse order so the media job drains before MongoDB closes.
    await app.register(mediaCleanupPlugin);
    await app.ready();
    return app;
  } catch (error) {
    await app
      .close()
      .catch((closeError: unknown) =>
        app.log.error({ err: closeError }, "Failed to close API server"),
      );
    throw error;
  }
}
