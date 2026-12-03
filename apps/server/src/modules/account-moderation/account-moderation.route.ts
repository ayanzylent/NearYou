import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
import { idParams, response } from "../../schemas/http.js";
import { updateAccountStatus } from "./account-moderation.controller.js";
import { createAccountModerationSchemas } from "./account-moderation.schema.js";

const tags = ["Admin Moderation"];

export const accountModerationRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, ["admin"], ["active"]);
  const { statusBody, statusResponse } = createAccountModerationSchemas(app.constants.account);
  app.withTypeProvider<TypeBoxTypeProvider>().patch(
    "/:id/status",
    {
      schema: { tags, params: idParams, body: statusBody, response: response(statusResponse) },
    },
    updateAccountStatus,
  );
};
