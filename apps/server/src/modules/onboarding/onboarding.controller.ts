import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyRequest } from "fastify";
import { expectedRevision, ok } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { revisionHeaders } from "../../schemas/http.js";
import type { DetailsInput, GalleryInput } from "./onboarding.schema.js";
import { getSnapshot, saveDetails, submitProfile, updateGallery } from "./onboarding.service.js";

type RevisionHeaders = Static<typeof revisionHeaders>;

export async function getOnboardingSnapshot(request: FastifyRequest) {
  const ownerId = authenticatedUserId(request);
  return ok(await getSnapshot(ownerId, request.server.mediaStore, request.server.constants));
}

export async function saveOnboardingDetails(
  request: FastifyRequest<{ Headers: RevisionHeaders; Body: DetailsInput }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(
    await saveDetails(
      ownerId,
      revision,
      request.body,
      request.server.mediaStore,
      request.server.constants,
    ),
  );
}

export async function updateOnboardingGallery(
  request: FastifyRequest<{ Headers: RevisionHeaders; Body: GalleryInput }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(
    await updateGallery(
      ownerId,
      revision,
      request.body.media,
      request.server.mediaStore,
      request.server.constants,
    ),
  );
}

export async function submitOnboardingProfile(
  request: FastifyRequest<{ Headers: RevisionHeaders }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(await submitProfile(ownerId, revision, request.server.constants));
}
