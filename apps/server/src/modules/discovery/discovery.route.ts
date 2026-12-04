import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyPluginAsync } from "fastify";
import { addAuthGuards } from "../../middleware/permissions.middleware.js";
import { listDiscoverableMembers } from "./discovery.controller.js";
import { discoveryQuery } from "./discovery.schema.js";

const tags = ["Discovery"];

export const discoveryRoutes: FastifyPluginAsync = async (app) => {
  addAuthGuards(app, ["member"], ["approved"]);
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  router.get(
    "/",
    { prefixTrailingSlash: "no-slash", schema: { tags, querystring: discoveryQuery } },
    listDiscoverableMembers,
  );
};
