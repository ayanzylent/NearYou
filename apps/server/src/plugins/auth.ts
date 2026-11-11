import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth, type DBFieldAttribute, type User } from "better-auth";
import type { FieldAttributeToObject } from "better-auth/db";
import { fromNodeHeaders } from "better-auth/node";
import type { FastifyInstance } from "fastify";
import type { IntegrationConfig } from "../config/env.js";
import { accountStates, roles } from "../constants/domain.js";
import type { Database } from "../lib/database.js";
import type { AuthTransport } from "../types/services.js";

const additionalFields = {
  dateOfBirth: { type: "string", required: false, input: false, returned: false },
  role: { type: [...roles], defaultValue: "member", input: false, returned: false },
  status: { type: [...accountStates], defaultValue: "active", input: false, returned: false },
} satisfies Record<string, DBFieldAttribute>;

export type AuthUserDocument = Pick<User, "name" | "updatedAt"> &
  Partial<FieldAttributeToObject<typeof additionalFields>>;

export function createAuth(database: Database, config: IntegrationConfig, webOrigin: string) {
  return betterAuth({
    database: mongodbAdapter(database.db, { client: database.connection.getClient() }),
    baseURL: webOrigin,
    secret: config.authSecret,
    trustedOrigins: [webOrigin],
    disabledPaths: ["/update-user", "/delete-user", "/delete-user/callback"],
    socialProviders: {
      google: {
        clientId: config.googleClientId,
        clientSecret: config.googleClientSecret,
        overrideUserInfoOnSignIn: false,
        disableIdTokenSignIn: true,
      },
    },
    account: { accountLinking: { enabled: false }, encryptOAuthTokens: true },
    user: { additionalFields },
    telemetry: { enabled: false },
  });
}

export function authTransport(auth: ReturnType<typeof createAuth>): AuthTransport {
  return {
    handle: (request) => auth.handler(request),
    async sessionUserId(headers) {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(headers),
        query: { disableCookieCache: true },
      });
      return session?.user.id;
    },
  };
}

export function registerAuth(app: FastifyInstance, auth: AuthTransport, webOrigin: string) {
  app.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    async handler(request, reply) {
      const headers = fromNodeHeaders(request.headers);
      headers.delete("content-length");
      const body = request.body === undefined ? undefined : JSON.stringify(request.body);
      const response = await auth.handle(
        new Request(`${webOrigin}${request.url}`, { method: request.method, headers, body }),
      );
      for (const [name, value] of response.headers) {
        if (name !== "set-cookie") reply.header(name, value);
      }
      const cookies = response.headers.getSetCookie();
      if (cookies.length) reply.header("set-cookie", cookies);
      return reply
        .code(response.status)
        .send(response.body ? Buffer.from(await response.arrayBuffer()) : null);
    },
  });
}
