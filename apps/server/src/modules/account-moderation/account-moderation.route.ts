import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyInstance } from "fastify";
import { idParams, response } from "../../schemas/http.js";
import { updateAccountStatus } from "./account-moderation.controller.js";
import { createAccountModerationSchemas } from "./account-moderation.schema.js";

export function accountModerationRoutes(app: FastifyInstance) {
  const { statusBody, statusResponse } = createAccountModerationSchemas(app.constants.account);
  app.withTypeProvider<TypeBoxTypeProvider>().patch(
    "/users/:id/status",
    {
      schema: { params: idParams, body: statusBody, response: response(statusResponse) },
    },
    updateAccountStatus,
  );
}
