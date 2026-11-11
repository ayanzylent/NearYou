import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyReply, FastifyRequest } from "fastify";
import { maxImageBytes } from "../../constants/domain.js";
import { ApiError, ok, sendPrivateImage } from "../../lib/http.js";
import { authenticate, authenticateActive } from "../../middleware/access.js";
import type { idParams } from "../../schemas/http.js";
import type { Services } from "../../types/services.js";
import type {
  DetailsInput,
  galleryBody,
  revisionHeaders,
  uploadParams,
} from "./onboarding.schema.js";
import {
  getOwnerImage,
  getSnapshot,
  saveDetails,
  submitProfile,
  updateGallery,
  uploadMedia,
} from "./onboarding.service.js";

type RevisionHeaders = Static<typeof revisionHeaders>;

function expectedRevision(headers: RevisionHeaders) {
  const header = headers["if-match"];
  if (header === undefined) throw new ApiError(428, "REVISION_REQUIRED");
  return Number(header.slice(1, -1));
}

export function onboardingHandlers(services: Services) {
  return {
    async get(request: FastifyRequest) {
      const user = await authenticate(request, services);
      return ok(await getSnapshot(services, user));
    },

    async save(request: FastifyRequest<{ Headers: RevisionHeaders; Body: DetailsInput }>) {
      const user = await authenticateActive(request, services);
      const updated = await saveDetails(
        services,
        user._id.toHexString(),
        expectedRevision(request.headers),
        request.body,
      );
      return ok(await getSnapshot(services, updated));
    },

    async upload(
      request: FastifyRequest<{ Headers: RevisionHeaders; Params: Static<typeof uploadParams> }>,
    ) {
      const user = await authenticateActive(request, services);
      const revision = expectedRevision(request.headers);
      let bytes: Buffer | undefined;
      const parts = request.parts({
        limits: { files: 1, fields: 0, parts: 2, fileSize: maxImageBytes + 1 },
      });
      for await (const part of parts) {
        if (part.type !== "file" || part.fieldname !== "file") {
          throw new ApiError(400, "EXPECTED_IMAGE_FILE");
        }
        bytes = await part.toBuffer();
      }
      if (!bytes) throw new ApiError(400, "EXPECTED_IMAGE_FILE");
      await uploadMedia(services, user._id.toHexString(), revision, request.params.slot, bytes);
      return ok(await getSnapshot(services, user));
    },

    async gallery(
      request: FastifyRequest<{ Headers: RevisionHeaders; Body: Static<typeof galleryBody> }>,
    ) {
      const user = await authenticateActive(request, services);
      await updateGallery(
        services,
        user._id.toHexString(),
        expectedRevision(request.headers),
        request.body.media,
      );
      return ok(await getSnapshot(services, user));
    },

    async image(request: FastifyRequest<{ Params: Static<typeof idParams> }>, reply: FastifyReply) {
      const user = await authenticateActive(request, services);
      const asset = await getOwnerImage(services, user._id.toHexString(), request.params.id);
      return sendPrivateImage(reply, services.storage, asset);
    },

    async submit(request: FastifyRequest<{ Headers: RevisionHeaders }>) {
      const user = await authenticateActive(request, services);
      const review = await submitProfile(
        services,
        user._id.toHexString(),
        expectedRevision(request.headers),
      );
      return ok(review);
    },
  };
}
