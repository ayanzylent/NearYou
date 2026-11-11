import type { FastifyRequest } from "fastify";
import { Types } from "mongoose";
import type { roles } from "../constants/domain.js";
import { ApiError } from "../lib/http.js";
import type { Services } from "../types/services.js";

export async function authenticate(request: FastifyRequest, services: Services) {
  const id = await services.auth.sessionUserId(request.headers);
  if (!id || !Types.ObjectId.isValid(id)) throw new ApiError(401, "SIGN_IN_REQUIRED");
  const user = await services.database.users.findOne({ _id: new Types.ObjectId(id) });
  if (!user) throw new ApiError(401, "SIGN_IN_REQUIRED");
  return user;
}

export type AuthenticatedUser = Awaited<ReturnType<typeof authenticate>>;

export async function authenticateActive(request: FastifyRequest, services: Services) {
  const user = await authenticate(request, services);
  if (user.status && user.status !== "active") throw new ApiError(403, "ACCOUNT_RESTRICTED");
  return user;
}

export async function requireRole(
  request: FastifyRequest,
  services: Services,
  ...allowed: (typeof roles)[number][]
) {
  const user = await authenticateActive(request, services);
  if (!allowed.includes(user.role ?? "member")) throw new ApiError(403, "STAFF_ROLE_REQUIRED");
  return user;
}
