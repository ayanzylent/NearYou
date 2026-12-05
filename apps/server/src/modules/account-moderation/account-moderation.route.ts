import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
import { idParams, response } from "../../schemas/http.js";
import { listAccountsForModeration, updateAccountStatus } from "./account-moderation.controller.js";
import { createAccountModerationSchemas } from "./account-moderation.schema.js";

const tags = ["Admin Moderation"];

export const accountModerationRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, ["admin"], ["active"]);
  const { statusBody, statusResponse, userListQuery, userListResponse } =
    createAccountModerationSchemas(app.constants);
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  router.get(
    "/",
    {
      prefixTrailingSlash: "no-slash",
      schema: { tags, querystring: userListQuery, response: response(userListResponse) },
    },
    listAccountsForModeration,
  );
  router.patch(
    "/:id/status",
    {
      schema: { tags, params: idParams, body: statusBody, response: response(statusResponse) },
    },
    updateAccountStatus,
  );
};
