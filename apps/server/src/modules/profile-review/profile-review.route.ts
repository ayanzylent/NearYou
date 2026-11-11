import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyInstance } from "fastify";
import { idParams, imageResponse, paginationQuery, response } from "../../schemas/http.js";
import { reviewSummary } from "../../schemas/profile.js";
import type { Services } from "../../types/services.js";
import { profileReviewHandlers } from "./profile-review.handler.js";
import {
  decisionBody,
  detailsResponse,
  queueResponse,
  reviewMediaParams,
} from "./profile-review.schema.js";

export function profileReviewRoutes(app: FastifyInstance, services: Services) {
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  const handlers = profileReviewHandlers(services);
  const prefix = "/api/v1/admin/reviews";

  router.get(
    prefix,
    { schema: { querystring: paginationQuery, response: response(queueResponse) } },
    handlers.list,
  );
  router.get(
    `${prefix}/:id`,
    { schema: { params: idParams, response: response(detailsResponse) } },
    handlers.details,
  );
  router.get(
    `${prefix}/:id/media/:assetId`,
    { schema: { params: reviewMediaParams, response: imageResponse } },
    handlers.image,
  );
  router.post(
    `${prefix}/:id/decision`,
    { schema: { params: idParams, body: decisionBody, response: response(reviewSummary) } },
    handlers.decide,
  );
}
