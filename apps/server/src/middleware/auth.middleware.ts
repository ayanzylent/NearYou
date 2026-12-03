import { isAPIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import type { FastifyRequest } from "fastify";
import { Types } from "mongoose";
import { ApiError } from "../lib/http.js";
import type { AccountStatus, Role } from "../plugins/constants.plugin.js";

declare module "fastify" {
  interface FastifyRequest {
    auth: { readonly userId: string; readonly role: Role; readonly status: AccountStatus } | null;
  }
}

export async function authenticate(request: FastifyRequest) {
  request.auth = null;
  const session = await request.server.authApi
    .getSession({ headers: fromNodeHeaders(request.headers) })
    .catch((error: unknown) => {
      if (isAPIError(error)) {
        if (error.statusCode === 401) return null;
        if (error.statusCode === 500 && error.body?.code === "FAILED_TO_GET_SESSION") {
          throw new ApiError(503, "AUTH_UNAVAILABLE", { cause: error });
        }
      }
      throw new ApiError(500, "INTERNAL_ERROR", { cause: error });
    });
  if (!session) throw new ApiError(401, "SIGN_IN_REQUIRED");

  const { id, role, status = "active" } = session.user;
  if (typeof id !== "string" || !Types.ObjectId.isValid(id))
    throw new ApiError(401, "SIGN_IN_REQUIRED");
  const { roles, accountStates } = request.server.constants.account;
  if (!roles.includes(role) || !accountStates.includes(status)) {
    throw new ApiError(500, "INTERNAL_ERROR", {
      cause: new Error(`Invalid claim: ${role}/${status}`),
    });
  }
  request.auth = { userId: id.toLowerCase(), role, status };
}

export function authenticatedUserId(request: FastifyRequest) {
  if (!request.auth) throw new Error("Route requires authentication");
  return request.auth.userId;
}
