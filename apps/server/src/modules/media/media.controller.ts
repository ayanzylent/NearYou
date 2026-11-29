import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ApiError, expectedRevision, ok, sendPrivateImage } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { revisionHeaders } from "../../schemas/http.js";
import { getOwnerImage } from "../onboarding/onboarding.service.js";
import type { ownerImageParams, ReserveUploadInput, uploadIdParams } from "./media.schema.js";
import { completeMediaUpload, reserveMediaUpload } from "./media.service.js";

type RevisionHeaders = Static<typeof revisionHeaders>;

export async function reserveUpload(
  request: FastifyRequest<{ Headers: RevisionHeaders; Body: ReserveUploadInput }>,
  reply: FastifyReply,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  const reservation = await reserveMediaUpload(
    ownerId,
    revision,
    request.body,
    request.server.mediaStore,
    request.server.env.R2_UPLOADS_ENABLED,
    request.server.constants,
  );
  if (reservation.rateLimited) {
    reply.header("retry-after", reservation.retryAfterSeconds);
    throw new ApiError(429, "UPLOAD_RATE_LIMITED");
  }
  if (reservation.created) {
    request.log.info({ uploadId: reservation.data.uploadId }, "Media upload reserved");
  }
  return ok(reservation.data);
}

export async function completeUpload(
  request: FastifyRequest<{
    Headers: RevisionHeaders;
    Params: Static<typeof uploadIdParams>;
  }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  const { uploadId } = request.params;
  const result = await completeMediaUpload(
    ownerId,
    revision,
    uploadId,
    request.server.mediaStore,
    request.log,
    request.server.constants,
  );
  return ok(result);
}

export async function readOwnerImage(
  request: FastifyRequest<{ Params: Static<typeof ownerImageParams> }>,
  reply: FastifyReply,
) {
  const ownerId = authenticatedUserId(request);
  const asset = await getOwnerImage(ownerId, request.params.media);
  return sendPrivateImage(reply, request.server.mediaStore, asset);
}
