import type { FastifyRequest } from "fastify";
import { ok } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { CompleteUploadsInput, ReserveUploadsInput } from "./media.schema.js";
import { completeMediaUploads, reserveMediaUploads } from "./media.service.js";

export async function reserveUploads(request: FastifyRequest<{ Body: ReserveUploadsInput }>) {
  const ownerId = authenticatedUserId(request);
  const reservation = await reserveMediaUploads(
    ownerId,
    request.body,
    request.server.mediaStore,
    request.server.env.R2_UPLOADS_ENABLED,
    request.server.constants,
  );
  if (reservation.createdCount > 0) {
    request.log.info({ count: reservation.createdCount }, "Media uploads reserved");
  }
  return ok({ uploads: reservation.uploads });
}

export async function completeUploads(request: FastifyRequest<{ Body: CompleteUploadsInput }>) {
  const ownerId = authenticatedUserId(request);
  const result = await completeMediaUploads(
    ownerId,
    request.body.uploadIds,
    request.server.mediaStore,
    request.log,
    request.server.constants,
  );
  return ok(result);
}
