import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { ApiError } from "../../lib/http.js";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
import { response, revisionHeaders, revisionWriteDocs } from "../../schemas/http.js";
import { createOnboardingSchemas } from "../onboarding/onboarding.schema.js";
import { completeUpload, reserveUpload } from "./media.controller.js";
import {
  completeUploadBody,
  createReserveUploadBody,
  createUploadAttachment,
  uploadIdParams,
  uploadReservation,
} from "./media.schema.js";

const tags = ["Media"];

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
  addAuthGuards(app, ["member"], app.constants.account.unrestrictedMemberStates);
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
};
