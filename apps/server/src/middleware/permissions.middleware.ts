import type { FastifyRequest } from "fastify";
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

export async function lockAccountActor(
  id: string,
  session: ClientSession,
  account: Constants["account"],
  ...roles: AllowedRoles
) {
  // Write the same account document as role and status changes, so MongoDB can retry on conflict.
  const actor = await Users.findOneAndUpdate(
    { _id: new Types.ObjectId(id) },
    { $inc: { onboardingMutationVersion: 1 } },
    { session, returnDocument: "after" },
  );
  if (!actor) throw new ApiError(401, "SIGN_IN_REQUIRED");
  const statuses: AllowedStatuses = roles.includes("member")
    ? account.unrestrictedMemberStates
    : ["active"];
  if (!statuses.includes(actor.status ?? "active")) throw new ApiError(403, "ACCOUNT_RESTRICTED");
  if (!roles.includes(actor.role)) throw new ApiError(403, "ROLE_FORBIDDEN");
  return actor;
}
