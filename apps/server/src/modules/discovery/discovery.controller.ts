import type { Static } from "@fastify/type-provider-typebox";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ok, sendPrivateImage } from "../../lib/http.js";
import { requireChatPeer } from "../../lib/member-eligibility.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { idParams } from "../../schemas/http.js";
import type { discoveryQuery } from "./discovery.schema.js";
import { getDiscoverPhoto, listDiscover } from "./discovery.service.js";

export async function listDiscoverableMembers(
  request: FastifyRequest<{ Querystring: Static<typeof discoveryQuery> }>,
) {
  const { discovery, profile } = request.server.constants;
  const member = await requireChatPeer(authenticatedUserId(request), profile);
  return ok(await listDiscover(member, discovery.pageSize, profile, request.query.cursor));
}

export async function sendDiscoverableMemberPhoto(
  request: FastifyRequest<{ Params: Static<typeof idParams> }>,
  reply: FastifyReply,
) {
  const { profile } = request.server.constants;
  const member = await requireChatPeer(authenticatedUserId(request), profile);
  const asset = await getDiscoverPhoto(member, request.params.id, profile);
  return sendPrivateImage(reply, request.server.mediaStore, asset);
}
