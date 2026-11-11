import Fastify, { LogController } from "fastify";
import type { ServerConfig } from "./config/env.js";
import { startMediaCleanup } from "./jobs/media-cleanup.js";
import { openDatabase } from "./lib/database.js";
import { createR2Store } from "./lib/storage.js";
import { accountModerationRoutes } from "./modules/account-moderation/account-moderation.route.js";
import { onboardingRoutes } from "./modules/onboarding/onboarding.route.js";
import { profileReviewRoutes } from "./modules/profile-review/profile-review.route.js";
import { authTransport, createAuth, registerAuth } from "./plugins/auth.js";
import { registerHttp } from "./plugins/http.js";
import type { Services } from "./types/services.js";

type ServerOverrides = Partial<Pick<Services, "database" | "auth" | "storage" | "now">> & {
  cleanup?: boolean;
  logger?: boolean;
};

export async function buildServer(config: ServerConfig, overrides: ServerOverrides = {}) {
  const app = Fastify({
    logger: overrides.logger ?? {
      redact: ["req.headers.authorization", "req.headers.cookie", "res.headers['set-cookie']"],
    },
    logController: new LogController({ disableRequestLogging: true }),
  });
  const { integration, webOrigin } = config;
  try {
    const database = integration
      ? (overrides.database ?? (await openDatabase(integration.mongoUri)))
      : undefined;
    if (database && !overrides.database) {
      app.addHook("onClose", () => database.connection.close());
    }
    await registerHttp(app, webOrigin, database?.db);

    if (integration && database) {
      const services: Services = {
        database,
        config: integration,
        auth: overrides.auth ?? authTransport(createAuth(database, integration, webOrigin)),
        storage: overrides.storage ?? createR2Store(integration),
        now: overrides.now ?? (() => new Date()),
      };
      registerAuth(app, services.auth, webOrigin);
      onboardingRoutes(app, services);
      profileReviewRoutes(app, services);
      accountModerationRoutes(app, services);
      if (overrides.cleanup !== false) {
        app.addHook("onClose", startMediaCleanup(services, app.log));
      }
    }
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}
