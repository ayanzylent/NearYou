import type { Static } from "@fastify/type-provider-typebox";
import { fromNodeHeaders } from "better-auth/node";
import type { FastifyReply, FastifyRequest } from "fastify";
import { expectedRevision, ok } from "../../lib/http.js";
import { authenticatedUserId } from "../../middleware/auth.middleware.js";
import type { revisionHeaders } from "../../schemas/http.js";
import type { AccountDetailsInput, AccountPhotosInput } from "./account.schema.js";
import {
  deleteAccount,
  getAccountSnapshot,
  saveAccountDetails,
  saveAccountPhotos,
} from "./account.service.js";

type RevisionHeaders = Static<typeof revisionHeaders>;

export async function getOwnAccount(request: FastifyRequest) {
  const ownerId = authenticatedUserId(request);
  return ok(await getAccountSnapshot(ownerId, request.server.mediaStore, request.server.constants));
}

export async function updateOwnAccountDetails(
  request: FastifyRequest<{ Headers: RevisionHeaders; Body: AccountDetailsInput }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(
    await saveAccountDetails(
      ownerId,
      revision,
      request.body,
      request.server.mediaStore,
      request.server.constants,
    ),
  );
}

export async function updateOwnAccountPhotos(
  request: FastifyRequest<{ Headers: RevisionHeaders; Body: AccountPhotosInput }>,
) {
  const ownerId = authenticatedUserId(request);
  const revision = expectedRevision(request.headers["if-match"]);
  return ok(
    await saveAccountPhotos(
      ownerId,
      revision,
      request.body,
      request.server.mediaStore,
      request.server.constants,
    ),
  );
}

export async function deleteOwnAccount(request: FastifyRequest, reply: FastifyReply) {
  const ownerId = authenticatedUserId(request);
  const result = await deleteAccount(ownerId);
  const signOutResponse = await request.server.authApi
    .signOut?.({ headers: fromNodeHeaders(request.headers), asResponse: true })
    .catch((error: unknown) => {
      request.log.warn({ err: error }, "Failed to clear session cookie after account deletion");
      return undefined;
    });
  const cookies = signOutResponse?.headers.getSetCookie() ?? [];
  if (cookies.length) reply.header("set-cookie", cookies);
  reply.header("cache-control", "private, no-store");
  return ok(result);
}
