import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { type BetterAuthOptions, betterAuth } from "better-auth";
import { fromNodeHeaders } from "better-auth/node";
import fp from "fastify-plugin";
import mongoose from "mongoose";
import type { AccountStatus, Constants, Role } from "./constants.plugin.js";
import { parseCookieDomain, parseOriginList } from "./env.plugin.js";

export type SessionUser = { id: string; role: Role; status?: AccountStatus };

declare module "fastify" {
  interface FastifyInstance {
    authApi: {
      getSession(options: { headers: Headers }): Promise<{ user: SessionUser } | null>;
      signOut?(options: { headers: Headers; asResponse: true }): Promise<Response>;
    };
  }
}

export function createAuthOptions({
  appName,
  database,
  apiOrigin,
  webOrigins,
  cookieDomain,
  secret,
  googleClientId,
  googleClientSecret,
  roles,
  accountStates,
}: {
  appName: string;
  database: BetterAuthOptions["database"];
  apiOrigin: string;
  webOrigins: readonly string[];
  cookieDomain?: string;
  secret: string;
  googleClientId: string;
  googleClientSecret: string;
  roles: Constants["account"]["roles"];
  accountStates: Constants["account"]["accountStates"];
}) {
  return {
    appName,
    database,
    baseURL: apiOrigin,
    secret,
    trustedOrigins: [...webOrigins],
    ...(cookieDomain && {
      advanced: {
        crossSubDomainCookies: { enabled: true, domain: cookieDomain },
      },
    }),
    disabledPaths: ["/update-user", "/delete-user", "/delete-user/callback"],
    socialProviders: {
      google: {
        clientId: googleClientId,
        clientSecret: googleClientSecret,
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
  } satisfies BetterAuthOptions;
}

export const authPlugin = fp(
  async function authPlugin(app) {
    const {
      WEB_ORIGIN,
      API_ORIGIN,
      COOKIE_DOMAIN,
      BETTER_AUTH_SECRET,
      GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
    } = app.env;
    const { roles, accountStates } = app.constants.account;
    const webOrigins = parseOriginList(WEB_ORIGIN);
    const apiOrigin = new URL(API_ORIGIN).origin;
    const cookieDomain = parseCookieDomain(COOKIE_DOMAIN);
    const client = mongoose.connection.getClient();
    const auth = betterAuth(
      createAuthOptions({
        appName: app.constants.app.name,
        database: mongodbAdapter(client.db(), { client }),
        apiOrigin,
        webOrigins,
        cookieDomain,
        secret: BETTER_AUTH_SECRET,
        googleClientId: GOOGLE_CLIENT_ID,
        googleClientSecret: GOOGLE_CLIENT_SECRET,
        roles,
        accountStates,
      }),
    );
    app.decorate("authApi", auth.api);

    app.all("/api/auth/*", { schema: { hide: true } }, async (request, reply) => {
      if (request.method !== "GET" && request.method !== "POST" && request.method !== "HEAD") {
        return reply.callNotFound();
      }

      const headers = fromNodeHeaders(request.headers);
      headers.delete("content-length");
      const body = request.body === undefined ? undefined : JSON.stringify(request.body);
      const response = await auth.handler(
        new Request(`${apiOrigin}${request.url}`, { method: request.method, headers, body }),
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
