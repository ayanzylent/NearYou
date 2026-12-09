import assert from "node:assert/strict";
import test from "node:test";
import fastifyEnv from "@fastify/env";
import { TypeBoxValidatorCompiler } from "@fastify/type-provider-typebox";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import Fastify from "fastify";
import { createAuthOptions } from "../src/plugins/auth.plugin.js";
import { constantsPlugin } from "../src/plugins/constants.plugin.js";
import {
  envOptions,
  normalizeAndValidateEnv,
  parseCookieDomain,
  parseOriginList,
  validateCookieDomainCompatibility,
} from "../src/plugins/env.plugin.js";

function validEnvData(overrides: Record<string, unknown> = {}) {
  return {
    MONGODB_URI: "mongodb://localhost:27017/nearyou",
    BETTER_AUTH_SECRET: "a".repeat(32),
    GOOGLE_CLIENT_ID: "google-client-id",
    GOOGLE_CLIENT_SECRET: "google-client-secret",
    R2_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
    R2_ACCESS_KEY_ID: "r2-key",
    R2_SECRET_ACCESS_KEY: "r2-secret",
    R2_BUCKET: "nearyou-media",
    ...overrides,
  };
}

test("parseOriginList and parseCookieDomain validate multi-origin WEB_ORIGIN and COOKIE_DOMAIN", () => {
  assert.deepEqual(
    parseOriginList(" https://example.com , https://app.example.com, https://example.com "),
    ["https://example.com", "https://app.example.com"],
  );
  assert.throws(() => parseOriginList("https://example.com/path"));
  assert.throws(() => parseOriginList("https://example.com,"));
  assert.throws(() => parseOriginList("ftp://example.com"));

  assert.equal(parseCookieDomain(undefined), undefined);
  assert.equal(parseCookieDomain("   "), undefined);
  assert.equal(parseCookieDomain("Example.COM "), "example.com");
  assert.equal(parseCookieDomain(".Example.COM"), "example.com");
  assert.throws(() => parseCookieDomain("..example.com"), /Invalid COOKIE_DOMAIN/);
  assert.throws(() => parseCookieDomain("localhost"), /Invalid COOKIE_DOMAIN/);
  assert.throws(() => parseCookieDomain("https://example.com"), /Invalid COOKIE_DOMAIN/);

  validateCookieDomainCompatibility(
    ["https://example.com", "https://app.example.com"],
    "https://api.example.com",
    "example.com",
  );
  assert.throws(() =>
    validateCookieDomainCompatibility(
      ["https://other.com"],
      "https://api.example.com",
      "example.com",
    ),
  );
  assert.throws(() =>
    validateCookieDomainCompatibility(
      ["https://example.com"],
      "https://api.other.com",
      "example.com",
    ),
  );
});

test("envOptions validates API_ORIGIN, multi-origin WEB_ORIGIN, and optional COOKIE_DOMAIN", async () => {
  const app = Fastify();
  app.setValidatorCompiler(TypeBoxValidatorCompiler);
  await app.register(fastifyEnv, {
    ...envOptions,
    dotenv: false,
    data: validEnvData({
      WEB_ORIGIN: "https://example.com,https://app.example.com",
      API_ORIGIN: "https://api.example.com",
      COOKIE_DOMAIN: ".example.com",
    }),
  });
  normalizeAndValidateEnv(app.env);
  assert.equal(app.env.API_ORIGIN, "https://api.example.com");
  assert.deepEqual(parseOriginList(app.env.WEB_ORIGIN), [
    "https://example.com",
    "https://app.example.com",
  ]);
  assert.equal(app.env.COOKIE_DOMAIN, "example.com");
  await app.close();

  const invalidCookieApp = Fastify();
  invalidCookieApp.setValidatorCompiler(TypeBoxValidatorCompiler);
  await invalidCookieApp.register(fastifyEnv, {
    ...envOptions,
    dotenv: false,
    data: validEnvData({
      COOKIE_DOMAIN: "localhost",
    }),
  });
  assert.throws(() => normalizeAndValidateEnv(invalidCookieApp.env), /Invalid COOKIE_DOMAIN/);
  await invalidCookieApp.close();

  const defaultsApp = Fastify();
  defaultsApp.setValidatorCompiler(TypeBoxValidatorCompiler);
  await defaultsApp.register(fastifyEnv, {
    ...envOptions,
    dotenv: false,
    data: validEnvData(),
  });
  assert.equal(defaultsApp.env.WEB_ORIGIN, "http://localhost:3000");
  assert.equal(defaultsApp.env.API_ORIGIN, "http://localhost:3001");
  assert.equal(defaultsApp.env.COOKIE_DOMAIN, undefined);
  await defaultsApp.close();
});

test("betterAuth options trust both UI origins, scope cookies to COOKIE_DOMAIN, and use API_ORIGIN for OAuth", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);
  const { roles, accountStates } = app.constants.account;

  const baseOptions = createAuthOptions({
    appName: app.constants.app.name,
    database: memoryAdapter({}),
    apiOrigin: "https://api.example.com",
    webOrigins: ["https://example.com", "https://app.example.com"],
    cookieDomain: "example.com",
    secret: "s".repeat(32),
    googleClientId: "google-id",
    googleClientSecret: "google-secret",
    roles,
    accountStates,
  });

  const auth = betterAuth({
    ...baseOptions,
    advanced: {
      ...baseOptions.advanced,
      disableOriginCheck: false,
    },
  });

  for (const allowedOrigin of ["https://example.com", "https://app.example.com"]) {
    const signOutResponse = await auth.handler(
      new Request("https://api.example.com/api/auth/sign-out", {
        method: "POST",
        headers: {
          origin: allowedOrigin,
          cookie: "__Secure-better-auth.session_token=stale-token",
          "content-type": "application/json",
        },
        body: "{}",
      }),
    );
    assert.equal(signOutResponse.status, 200, `${allowedOrigin} should be allowed to sign out`);
    const setCookies = signOutResponse.headers.getSetCookie();
    assert.ok(
      setCookies.some((cookie) => cookie.toLowerCase().includes("domain=example.com")),
      "sign-out should expire cookie using COOKIE_DOMAIN",
    );

    const signInResponse = await auth.handler(
      new Request("https://api.example.com/api/auth/sign-in/social", {
        method: "POST",
        headers: {
          origin: allowedOrigin,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          provider: "google",
          callbackURL: `${allowedOrigin}/`,
          errorCallbackURL: `${allowedOrigin}/?signInError=1`,
          disableRedirect: true,
        }),
      }),
    );
    assert.equal(signInResponse.status, 200);
    const payload = (await signInResponse.json()) as { url: string };
    const googleUrl = new URL(payload.url);
    assert.equal(
      googleUrl.searchParams.get("redirect_uri"),
      "https://api.example.com/api/auth/callback/google",
    );
  }

  const forbiddenSignOut = await auth.handler(
    new Request("https://api.example.com/api/auth/sign-out", {
      method: "POST",
      headers: {
        origin: "https://evil.example.com",
        cookie: "__Secure-better-auth.session_token=stale-token",
        "content-type": "application/json",
      },
      body: "{}",
    }),
  );
  assert.equal(forbiddenSignOut.status, 403);
  assert.deepEqual(await forbiddenSignOut.json(), {
    code: "INVALID_ORIGIN",
    message: "Invalid origin",
  });

  const forbiddenCallback = await auth.handler(
    new Request("https://api.example.com/api/auth/sign-in/social", {
      method: "POST",
      headers: {
        origin: "https://example.com",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "https://evil.example.com/",
        disableRedirect: true,
      }),
    }),
  );
  assert.equal(forbiddenCallback.status, 403);

  await app.close();
});
