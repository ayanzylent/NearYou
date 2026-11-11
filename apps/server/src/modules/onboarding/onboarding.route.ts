import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyInstance } from "fastify";
import { idParams, imageResponse, response } from "../../schemas/http.js";
import { reviewSummary } from "../../schemas/profile.js";
import type { Services } from "../../types/services.js";
import { onboardingHandlers } from "./onboarding.handler.js";
import {
  detailsBody,
  galleryBody,
  onboardingSnapshot,
  revisionHeaders,
  uploadParams,
} from "./onboarding.schema.js";

export function onboardingRoutes(app: FastifyInstance, services: Services) {
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  const handlers = onboardingHandlers(services);
  const prefix = "/api/v1/user/onboarding";
  const snapshotResponse = response(onboardingSnapshot);

  router.get(prefix, { schema: { response: snapshotResponse } }, handlers.get);
  router.put(
    `${prefix}/details`,
    { schema: { headers: revisionHeaders, body: detailsBody, response: snapshotResponse } },
    handlers.save,
  );
  router.post(
    `${prefix}/media/:slot`,
    { schema: { params: uploadParams, headers: revisionHeaders, response: snapshotResponse } },
    handlers.upload,
  );
  router.put(
    `${prefix}/gallery`,
    { schema: { headers: revisionHeaders, body: galleryBody, response: snapshotResponse } },
    handlers.gallery,
  );
  router.get(
    `${prefix}/media/:id`,
    { schema: { params: idParams, response: imageResponse } },
    handlers.image,
  );
  router.post(
    `${prefix}/submit`,
    { schema: { headers: revisionHeaders, response: response(reviewSummary) } },
    handlers.submit,
  );
}
