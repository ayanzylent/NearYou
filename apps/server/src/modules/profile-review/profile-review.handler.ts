import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ok, sendPrivateImage } from "../../lib/http.js";
import { requireRole } from "../../middleware/access.js";
import type { idParams, paginationQuery } from "../../schemas/http.js";
import type { Services } from "../../types/services.js";
import type { ReviewDecision, reviewMediaParams } from "./profile-review.schema.js";
import {
  decideReview,
  getReviewDetails,
  getReviewImage,
  listPendingReviews,
} from "./profile-review.service.js";

type ReviewParams = Static<typeof idParams>;

export function profileReviewHandlers(services: Services) {
  const reviewer = (request: FastifyRequest) =>
    requireRole(request, services, "moderator", "admin");

  return {
    async list(request: FastifyRequest<{ Querystring: Static<typeof paginationQuery> }>) {
      await reviewer(request);
      const { cursor, limit } = request.query;
      return ok(await listPendingReviews(services, Number(limit ?? 25), cursor));
    },

    async details(request: FastifyRequest<{ Params: ReviewParams }>) {
      await reviewer(request);
      return ok(await getReviewDetails(services, request.params.id));
    },

    async image(
      request: FastifyRequest<{ Params: Static<typeof reviewMediaParams> }>,
      reply: FastifyReply,
    ) {
      await reviewer(request);
      const { id, assetId } = request.params;
      const asset = await getReviewImage(services, id, assetId);
      return sendPrivateImage(reply, services.storage, asset);
    },

    async decide(request: FastifyRequest<{ Params: ReviewParams; Body: ReviewDecision }>) {
      const user = await reviewer(request);
      const result = await decideReview(
        services,
        request.params.id,
        user._id.toHexString(),
        request.body,
      );
      return ok(result);
    },
  };
}
