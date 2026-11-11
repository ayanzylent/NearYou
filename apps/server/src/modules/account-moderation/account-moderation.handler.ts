import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyRequest } from "fastify";
import { ok } from "../../lib/http.js";
import { requireRole } from "../../middleware/access.js";
import type { idParams } from "../../schemas/http.js";
import type { Services } from "../../types/services.js";
import type { StatusAction } from "./account-moderation.schema.js";
import { changeAccountStatus } from "./account-moderation.service.js";

export function accountModerationHandler(services: Services) {
  return async (
    request: FastifyRequest<{ Params: Static<typeof idParams>; Body: StatusAction }>,
  ) => {
    const admin = await requireRole(request, services, "admin");
    const result = await changeAccountStatus(
      services,
      request.params.id,
      admin._id.toHexString(),
      request.body,
    );
    return ok(result);
  };
}
