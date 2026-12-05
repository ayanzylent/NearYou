import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
import { response } from "../../schemas/http.js";
import { completeUploads, reserveUploads } from "./media.controller.js";
import {
  createCompleteUploadsBody,
  createCompleteUploadsResponse,
  createReserveUploadsBody,
  reserveUploadsResponse,
} from "./media.schema.js";

const tags = ["Media"];

export const mediaRoutes: FastifyPluginAsync = async (app) => {
  const { media } = app.constants;
  addAuthGuards(app, ["member"], media.uploadMemberStates);
  const router = app.withTypeProvider<TypeBoxTypeProvider>();

  router.post(
    "/uploads",
    {
      bodyLimit: media.maxUploadMetadataBytes,
      schema: {
        tags,
        body: createReserveUploadsBody(media),
        response: response(reserveUploadsResponse),
      },
    },
    reserveUploads,
  );

  router.post(
    "/uploads/complete",
    {
      bodyLimit: media.maxUploadMetadataBytes,
      schema: {
        tags,
        body: createCompleteUploadsBody(media),
        response: response(createCompleteUploadsResponse(media)),
      },
    },
    completeUploads,
  );
};
