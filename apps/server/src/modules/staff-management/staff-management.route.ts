import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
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

const tags = ["Admin Staff"];

export const staffManagementRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, ["admin"], ["active"]);
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  const { account, staff } = app.constants;
  const addStaffBody = createAddStaffBody(staff.maxEmailLength);
  const { staffAccount, staffListResponse } = createStaffResponseSchemas(account);

  router.get(
    "/",
    {
      prefixTrailingSlash: "no-slash",
      schema: { tags, querystring: staffListQuery, response: response(staffListResponse) },
    },
    listStaffAccounts,
  );
  router.post(
    "/",
    {
      prefixTrailingSlash: "no-slash",
      schema: { tags, body: addStaffBody, response: response(staffAccount) },
    },
    grantStaffRole,
  );
  router.delete(
    "/:id",
    { schema: { tags, params: idParams, response: response(idParams) } },
    revokeStaffRole,
  );
};
