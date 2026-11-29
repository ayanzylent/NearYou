import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyRequest } from "fastify";
import { ok } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { idParams } from "../../schemas/http.js";
import type { createAddStaffBody, staffListQuery } from "./staff-management.schema.js";
import { addStaff, listStaff, revokeStaff } from "./staff-management.service.js";

export async function listStaffAccounts(
  request: FastifyRequest<{ Querystring: Static<typeof staffListQuery> }>,
) {
  const { account, staff } = request.server.constants;
  return ok(await listStaff(account.staffRoles, staff.pageSize, request.query.cursor));
}

export async function grantStaffRole(
  request: FastifyRequest<{ Body: Static<ReturnType<typeof createAddStaffBody>> }>,
) {
  const adminId = authenticatedUserId(request);
  return ok(await addStaff(adminId, request.body.email, request.server.constants.account));
}

export async function revokeStaffRole(
  request: FastifyRequest<{ Params: Static<typeof idParams> }>,
) {
  const adminId = authenticatedUserId(request);
  return ok(await revokeStaff(adminId, request.params.id, request.server.constants));
}
