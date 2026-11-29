import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { ApiError } from "../../lib/http.js";
import { authorizeRoles, requireAccountStatus } from "../../middleware/permissions.middleware.js";
import { imageResponse, response, revisionHeaders, revisionWriteDocs } from "../../schemas/http.js";
import { createOnboardingSchemas } from "../onboarding/onboarding.schema.js";
import { completeUpload, readOwnerImage, reserveUpload } from "./media.controller.js";
import {
  completeUploadBody,
  createReserveUploadBody,
  createUploadAttachment,
  ownerImageParams,
  uploadIdParams,
  uploadReservation,
} from "./media.schema.js";

const tags = ["Onboarding"];

async function requireJson(request: FastifyRequest) {
  if (
    request.headers["content-type"]?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json"
  ) {
    throw new ApiError(415, "JSON_REQUIRED");
  }
}

export const mediaRoutes: FastifyPluginAsync = async (app) => {
  const { maxUploadMetadataBytes } = app.constants.media;
  const { onboardingSnapshot } = createOnboardingSchemas(app.constants);
  app.addHook("onRequest", requireAccountStatus(...app.constants.account.unrestrictedMemberStates));
  app.addHook("onRequest", authorizeRoles("member"));
  const media = app.withTypeProvider<TypeBoxTypeProvider>();

  media.post(
    "/uploads",
    {
      onRequest: requireJson,
      bodyLimit: maxUploadMetadataBytes,
      config: revisionWriteDocs,
      schema: {
        tags,
        headers: revisionHeaders,
        body: createReserveUploadBody(app.constants.media),
        response: response(uploadReservation),
      },
    },
    reserveUpload,
  );

  media.post(
    "/uploads/:uploadId/complete",
    {
      onRequest: requireJson,
      bodyLimit: maxUploadMetadataBytes,
      config: revisionWriteDocs,
      schema: {
        tags,
        params: uploadIdParams,
        headers: revisionHeaders,
        body: completeUploadBody,
        response: response(createUploadAttachment(onboardingSnapshot)),
      },
    },
    completeUpload,
  );

  media.get(
    "/:media",
    { schema: { tags, params: ownerImageParams, response: imageResponse } },
    readOwnerImage,
  );
};
