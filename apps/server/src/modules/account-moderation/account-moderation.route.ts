import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyInstance } from "fastify";
import { idParams, response } from "../../schemas/http.js";
import type { Services } from "../../types/services.js";
import { accountModerationHandler } from "./account-moderation.handler.js";
import { statusBody, statusResponse } from "./account-moderation.schema.js";

export function accountModerationRoutes(app: FastifyInstance, services: Services) {
  app
    .withTypeProvider<TypeBoxTypeProvider>()
    .patch(
      "/api/v1/admin/users/:id/status",
      { schema: { params: idParams, body: statusBody, response: response(statusResponse) } },
      accountModerationHandler(services),
    );
}
