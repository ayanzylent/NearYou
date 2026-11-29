import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { idParams, response } from "../../schemas/http.js";
import {
  grantStaffRole,
  listStaffAccounts,
  revokeStaffRole,
} from "./staff-management.controller.js";
import {
  createAddStaffBody,
  createStaffResponseSchemas,
  staffListQuery,
} from "./staff-management.schema.js";

export const staffManagementRoutes: FastifyPluginAsync = async (app) => {
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  const { account, staff } = app.constants;
  const addStaffBody = createAddStaffBody(staff.maxEmailLength);
  const { staffAccount, staffListResponse } = createStaffResponseSchemas(account);

  router.get(
    "/",
    {
      prefixTrailingSlash: "no-slash",
      schema: { querystring: staffListQuery, response: response(staffListResponse) },
    },
    listStaffAccounts,
  );
  router.post(
    "/",
    {
      prefixTrailingSlash: "no-slash",
      schema: { body: addStaffBody, response: response(staffAccount) },
    },
    grantStaffRole,
  );
  router.delete(
    "/:id",
    { schema: { params: idParams, response: response(idParams) } },
    revokeStaffRole,
  );
};
