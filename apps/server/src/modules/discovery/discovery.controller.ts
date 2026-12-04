import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyRequest } from "fastify";
import { ok } from "../../lib/http.js";
import { requireChatPeer } from "../../lib/member-eligibility.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { discoveryQuery } from "./discovery.schema.js";
import { listDiscover } from "./discovery.service.js";

export async function listDiscoverableMembers(
  request: FastifyRequest<{ Querystring: Static<typeof discoveryQuery> }>,
) {
  const { discovery, profile } = request.server.constants;
  const member = await requireChatPeer(authenticatedUserId(request), profile);
  return ok(
    await listDiscover(
      member,
      discovery.pageSize,
      profile,
      request.server.mediaStore,
      request.query.cursor,
    ),
  );
}
