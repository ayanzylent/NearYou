import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { idParams, imageResponse, paginationQuery, response } from "../../schemas/http.js";
import {
  decideProfileReview,
  listProfileReviews,
  profileReviewDetails,
  profileReviewImage,
} from "./profile-review.controller.js";
import { createProfileReviewSchemas, reviewMediaParams } from "./profile-review.schema.js";

export const profileReviewRoutes: FastifyPluginAsync = async (app) => {
  const { decisionBody, detailsResponse, queueResponse, reviewSummary } =
    createProfileReviewSchemas(app.constants);
  const router = app.withTypeProvider<TypeBoxTypeProvider>();

  router.get(
    "/",
    {
      prefixTrailingSlash: "no-slash",
      schema: { querystring: paginationQuery, response: response(queueResponse) },
    },
    listProfileReviews,
  );
  router.get(
    "/:id",
    { schema: { params: idParams, response: response(detailsResponse) } },
    profileReviewDetails,
  );
  router.get(
    "/:id/media/:assetId",
    { schema: { params: reviewMediaParams, response: imageResponse } },
    profileReviewImage,
  );
  router.post(
    "/:id/decision",
    {
      schema: { params: idParams, body: decisionBody, response: response(reviewSummary) },
    },
    decideProfileReview,
  );
};
