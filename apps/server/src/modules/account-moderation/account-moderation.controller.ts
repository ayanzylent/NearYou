import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyRequest } from "fastify";
import { ok } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { idParams } from "../../schemas/http.js";
import type { StatusAction } from "./account-moderation.schema.js";
import { changeAccountStatus } from "./account-moderation.service.js";

export async function updateAccountStatus(
  request: FastifyRequest<{ Params: Static<typeof idParams>; Body: StatusAction }>,
) {
  const adminId = authenticatedUserId(request);
  const result = await changeAccountStatus(
    request.params.id,
    adminId,
    request.body,
    request.server.constants,
  );
  return ok(result);
}
