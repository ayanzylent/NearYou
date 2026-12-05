import type { FastifyInstance, FastifyRequest } from "fastify";
import { type ClientSession, Types } from "mongoose";
import { Users } from "../db/models/user.model.js";
import { ApiError } from "../lib/http.js";
import type { AccountStatus, Constants, Role } from "../plugins/constants.plugin.js";

type AllowedRoles = readonly [Role, ...Role[]];
type AllowedStatuses = readonly [AccountStatus, ...AccountStatus[]];

export function authorizeRoles(...roles: AllowedRoles) {
  return async (request: FastifyRequest) => {
    if (!request.auth) throw new ApiError(401, "SIGN_IN_REQUIRED");
    if (!roles.includes(request.auth.role)) throw new ApiError(403, "ROLE_FORBIDDEN");
  };
}

export function requireAccountStatus(...statuses: AllowedStatuses) {
  return async (request: FastifyRequest) => {
    if (!request.auth) throw new ApiError(401, "SIGN_IN_REQUIRED");
    if (!statuses.includes(request.auth.status)) throw new ApiError(403, "ACCOUNT_RESTRICTED");
  };
}

export function addAuthGuards(
  app: FastifyInstance,
  roles: AllowedRoles,
  statuses: AllowedStatuses,
) {
  app.addHook("onRequest", authorizeRoles(...roles));
  app.addHook("onRequest", requireAccountStatus(...statuses));
}

export function createAuthRevalidator(
  authenticate: (request: FastifyRequest) => Promise<void>,
  roles: AllowedRoles,
  statuses: AllowedStatuses,
) {
  const roleGuard = authorizeRoles(...roles);
  const statusGuard = requireAccountStatus(...statuses);
  return async (request: FastifyRequest) => {
    await authenticate(request);
    await roleGuard(request);
    await statusGuard(request);
  };
}

export async function lockAccountWithStatuses(
  id: string,
  session: ClientSession,
  roles: AllowedRoles,
  statuses: AllowedStatuses,
) {
  // Write the same account document as role and status changes, so MongoDB can retry on conflict.
  const actor = await Users.findOneAndUpdate(
    { _id: new Types.ObjectId(id) },
    { $inc: { onboardingMutationVersion: 1 } },
    { session, returnDocument: "after" },
  );
  if (!actor) throw new ApiError(401, "SIGN_IN_REQUIRED");
  if (!statuses.includes(actor.status ?? "active")) throw new ApiError(403, "ACCOUNT_RESTRICTED");
  if (!roles.includes(actor.role)) throw new ApiError(403, "ROLE_FORBIDDEN");
  return actor;
}

export function lockAccountActor(
  id: string,
  session: ClientSession,
  account: Constants["account"],
  ...roles: AllowedRoles
) {
  const statuses: AllowedStatuses = roles.includes("member")
    ? account.unrestrictedMemberStates
    : ["active"];
  return lockAccountWithStatuses(id, session, roles, statuses);
}
