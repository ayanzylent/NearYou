import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
import { idParams, paginationQuery, response } from "../../schemas/http.js";
import {
  decideProfileReview,
  listProfileReviews,
  pendingReviewCount,
  profileReviewDetails,
} from "./profile-review.controller.js";
import { createProfileReviewSchemas } from "./profile-review.schema.js";

const tags = ["Admin Reviews"];

export const profileReviewRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, app.constants.account.staffRoles, ["active"]);
  const { decisionBody, detailsResponse, pendingCountResponse, queueResponse, reviewSummary } =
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
    "/count",
    { schema: { tags, response: response(pendingCountResponse) } },
    pendingReviewCount,
  );
  router.get(
    "/:id",
    { schema: { tags, params: idParams, response: response(detailsResponse) } },
    profileReviewDetails,
  );
  router.post(
    "/:id/decision",
    {
      schema: { tags, params: idParams, body: decisionBody, response: response(reviewSummary) },
    },
    decideProfileReview,
  );
};
