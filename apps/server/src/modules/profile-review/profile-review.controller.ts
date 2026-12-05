import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyRequest } from "fastify";
import { ok } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { idParams, paginationQuery } from "../../schemas/http.js";
import type { ReviewDecision } from "./profile-review.schema.js";
import {
  countPendingReviews,
  decideReview,
  getReviewDetails,
  listPendingReviews,
} from "./profile-review.service.js";

type ReviewParams = Static<typeof idParams>;

export async function listProfileReviews(
  request: FastifyRequest<{ Querystring: Static<typeof paginationQuery> }>,
) {
  const { cursor, limit } = request.query;
  const { defaultPageSize } = request.server.constants.profileReview;
  return ok(
    await listPendingReviews(Number(limit ?? defaultPageSize), request.server.mediaStore, cursor),
  );
}

export async function pendingReviewCount() {
  return ok(await countPendingReviews());
}

export async function profileReviewDetails(request: FastifyRequest<{ Params: ReviewParams }>) {
  return ok(await getReviewDetails(request.params.id, request.server.mediaStore));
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
