import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyReply, FastifyRequest } from "fastify";
import { expectedRevision, ok, sendPrivateImage } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { revisionHeaders } from "../../schemas/http.js";
import type { DetailsInput, GalleryInput, ownerImageParams } from "./onboarding.schema.js";
import {
  getOwnerImage,
  getSnapshot,
  saveDetails,
  submitProfile,
  updateGallery,
} from "./onboarding.service.js";

type RevisionHeaders = Static<typeof revisionHeaders>;

export async function getOnboardingSnapshot(request: FastifyRequest) {
  const ownerId = authenticatedUserId(request);
  return ok(await getSnapshot(ownerId, request.server.constants));
}

export async function saveOnboardingDetails(
  request: FastifyRequest<{ Headers: RevisionHeaders; Body: DetailsInput }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(await saveDetails(ownerId, revision, request.body, request.server.constants));
}

export async function updateOnboardingGallery(
  request: FastifyRequest<{ Headers: RevisionHeaders; Body: GalleryInput }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(await updateGallery(ownerId, revision, request.body.media, request.server.constants));
}

export async function submitOnboardingProfile(
  request: FastifyRequest<{ Headers: RevisionHeaders }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(await submitProfile(ownerId, revision, request.server.constants));
}

export async function readOwnerImage(
  request: FastifyRequest<{ Params: Static<typeof ownerImageParams> }>,
  reply: FastifyReply,
) {
  const ownerId = authenticatedUserId(request);
  const asset = await getOwnerImage(ownerId, request.params.media);
  return sendPrivateImage(reply, request.server.mediaStore, asset);
}
