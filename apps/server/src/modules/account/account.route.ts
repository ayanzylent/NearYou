import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
import { response, revisionHeaders, revisionWriteDocs } from "../../schemas/http.js";
import {
  deleteOwnAccount,
  getOwnAccount,
  updateOwnAccountDetails,
  updateOwnAccountPhotos,
} from "./account.controller.js";
import { createAccountSchemas } from "./account.schema.js";

const tags = ["Account"];

export const accountRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, ["member"], ["approved"]);
  const { detailsBody, photosBody, accountSnapshot, deleteAccountResponse } = createAccountSchemas(
    app.constants,
  );
  const snapshotResponse = response(accountSnapshot);
  const router = app.withTypeProvider<TypeBoxTypeProvider>();

  router.get(
    "/",
    { prefixTrailingSlash: "no-slash", schema: { tags, response: snapshotResponse } },
    getOwnAccount,
  );
  router.put(
    "/details",
    {
      config: revisionWriteDocs,
      schema: { tags, headers: revisionHeaders, body: detailsBody, response: snapshotResponse },
    },
    updateOwnAccountDetails,
  );
  router.put(
    "/photos",
    {
      config: revisionWriteDocs,
      schema: { tags, headers: revisionHeaders, body: photosBody, response: snapshotResponse },
    },
    updateOwnAccountPhotos,
  );
  router.delete(
    "/",
    {
      prefixTrailingSlash: "no-slash",
      schema: { tags, response: response(deleteAccountResponse) },
    },
    deleteOwnAccount,
  );
};
