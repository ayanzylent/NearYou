import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ok, sendPrivateImage } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { idParams, paginationQuery } from "../../schemas/http.js";
import type { ReviewDecision, reviewMediaParams } from "./profile-review.schema.js";
import {
  decideReview,
  getReviewDetails,
  getReviewImage,
  listPendingReviews,
} from "./profile-review.service.js";

type ReviewParams = Static<typeof idParams>;

export async function listProfileReviews(
  request: FastifyRequest<{ Querystring: Static<typeof paginationQuery> }>,
) {
  const { cursor, limit } = request.query;
  const { defaultPageSize } = request.server.constants.profileReview;
  return ok(await listPendingReviews(Number(limit ?? defaultPageSize), cursor));
}

export async function profileReviewDetails(request: FastifyRequest<{ Params: ReviewParams }>) {
  return ok(await getReviewDetails(request.params.id));
}

export async function profileReviewImage(
  request: FastifyRequest<{ Params: Static<typeof reviewMediaParams> }>,
  reply: FastifyReply,
) {
  const { id, assetId } = request.params;
  const asset = await getReviewImage(id, assetId);
  return sendPrivateImage(reply, request.server.mediaStore, asset);
}

export async function decideProfileReview(
  request: FastifyRequest<{ Params: ReviewParams; Body: ReviewDecision }>,
) {
  const userId = authenticatedUserId(request);
  const result = await decideReview(
    request.params.id,
    userId,
    request.body,
    request.server.constants,
  );
  return ok(result);
}
