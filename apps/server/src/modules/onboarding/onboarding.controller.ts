import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyRequest } from "fastify";
import { expectedRevision, ok } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { revisionHeaders } from "../../schemas/http.js";
import type { DetailsInput, PhotosInput, SubmitInput } from "./onboarding.schema.js";
import { getSnapshot, saveDetails, savePhotos, submitProfile } from "./onboarding.service.js";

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

export async function saveOnboardingPhotos(
  request: FastifyRequest<{ Headers: RevisionHeaders; Body: PhotosInput }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(
    await savePhotos(
      ownerId,
      revision,
      request.body,
      request.server.mediaStore,
      request.server.constants,
    ),
  );
}

export async function submitOnboardingProfile(
  request: FastifyRequest<{ Headers: RevisionHeaders; Body?: SubmitInput }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(
    await submitProfile(
      ownerId,
      revision,
      request.server.constants,
      request.body?.verificationSelfieId,
    ),
  );
}
