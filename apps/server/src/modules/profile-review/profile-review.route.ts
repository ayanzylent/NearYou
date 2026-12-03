import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
import { idParams, imageResponse, paginationQuery, response } from "../../schemas/http.js";
import {
  decideProfileReview,
  listProfileReviews,
  profileReviewDetails,
  profileReviewImage,
} from "./profile-review.controller.js";
import { createProfileReviewSchemas, reviewMediaParams } from "./profile-review.schema.js";

const tags = ["Admin Reviews"];

export const profileReviewRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, app.constants.account.staffRoles, ["active"]);
  const { decisionBody, detailsResponse, queueResponse, reviewSummary } =
    createProfileReviewSchemas(app.constants);
  const router = app.withTypeProvider<TypeBoxTypeProvider>();

  router.get(
    "/",
    {
      prefixTrailingSlash: "no-slash",
      schema: { tags, querystring: paginationQuery, response: response(queueResponse) },
    },
    listProfileReviews,
  );
  router.get(
    "/:id",
    { schema: { tags, params: idParams, response: response(detailsResponse) } },
    profileReviewDetails,
  );
  router.get(
    "/:id/media/:assetId",
    { schema: { tags, params: reviewMediaParams, response: imageResponse } },
    profileReviewImage,
  );
  router.post(
    "/:id/decision",
    {
      schema: { tags, params: idParams, body: decisionBody, response: response(reviewSummary) },
    },
    decideProfileReview,
  );
};
