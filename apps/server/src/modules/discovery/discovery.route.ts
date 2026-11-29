import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { FastifyInstance } from "fastify";
import { idParams, imageResponse } from "../../schemas/http.js";
import { listDiscoverableMembers, sendDiscoverableMemberPhoto } from "./discovery.controller.js";
import { discoveryQuery } from "./discovery.schema.js";

export function discoveryRoutes(app: FastifyInstance) {
  const router = app.withTypeProvider<TypeBoxTypeProvider>();
  router.get("/discover", { schema: { querystring: discoveryQuery } }, listDiscoverableMembers);
  router.get(
    "/discover/:id/photo",
    { schema: { params: idParams, response: imageResponse } },
    sendDiscoverableMemberPhoto,
  );
}
