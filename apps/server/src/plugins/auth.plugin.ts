import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { fromNodeHeaders } from "better-auth/node";
import fp from "fastify-plugin";
import mongoose from "mongoose";
import type { AccountStatus, Role } from "./constants.plugin.js";

export type SessionUser = { id: string; role: Role; status?: AccountStatus };

declare module "fastify" {
  interface FastifyInstance {
    authApi: {
      getSession(options: { headers: Headers }): Promise<{ user: SessionUser } | null>;
      signOut?(options: { headers: Headers; asResponse: true }): Promise<Response>;
    };
  }
}

export const authPlugin = fp(
  async function authPlugin(app) {
    const { WEB_ORIGIN, BETTER_AUTH_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = app.env;
    const { roles, accountStates } = app.constants.account;
    const webOrigin = new URL(WEB_ORIGIN).origin;
    const client = mongoose.connection.getClient();
    const auth = betterAuth({
      appName: app.constants.app.name,
      database: mongodbAdapter(client.db(), { client }),
      baseURL: webOrigin,
      secret: BETTER_AUTH_SECRET,
      trustedOrigins: [webOrigin],
      disabledPaths: ["/update-user", "/delete-user", "/delete-user/callback"],
      socialProviders: {
        google: {
          clientId: GOOGLE_CLIENT_ID,
          clientSecret: GOOGLE_CLIENT_SECRET,
          overrideUserInfoOnSignIn: false,
          disableIdTokenSignIn: true,
        },
      },
      account: { accountLinking: { enabled: false }, encryptOAuthTokens: true },
      session: { cookieCache: { enabled: false }, deferSessionRefresh: true },
      user: {
        additionalFields: {
          dateOfBirth: { type: "string", required: false, input: false, returned: false },
          role: { type: [...roles], defaultValue: "member", input: false, returned: true },
          status: {
            type: [...accountStates],
            // New members start onboarding as active. The current review sets their next status.
            defaultValue: "active",
            input: false,
            returned: true,
          },
        },
      },
      telemetry: { enabled: false },
    });
    app.decorate("authApi", auth.api);

    app.all("/api/auth/*", { schema: { hide: true } }, async (request, reply) => {
      if (request.method !== "GET" && request.method !== "POST" && request.method !== "HEAD") {
        return reply.callNotFound();
      }

      const headers = fromNodeHeaders(request.headers);
      headers.delete("content-length");
      const body = request.body === undefined ? undefined : JSON.stringify(request.body);
      const response = await auth.handler(
        new Request(`${webOrigin}${request.url}`, { method: request.method, headers, body }),
      );
      for (const [name, value] of response.headers) {
        if (name !== "set-cookie") reply.header(name, value);
      }
      reply.header("cache-control", "private, no-store");
      const cookies = response.headers.getSetCookie();
      if (cookies.length) reply.header("set-cookie", cookies);
      return reply
        .code(response.status)
        .send(response.body ? Buffer.from(await response.arrayBuffer()) : null);
    });
  },
  { name: "auth", dependencies: ["constants", "env"] },
);
