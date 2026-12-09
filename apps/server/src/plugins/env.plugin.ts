import fastifyEnv, { type FastifyEnvOptions } from "@fastify/env";
import { type Static, Type } from "@fastify/type-provider-typebox";
import fp from "fastify-plugin";

const requiredText = Type.String({ pattern: "\\S" });
const cookieDomainPattern =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export function parseHttpOrigin(value: string): string | undefined {
  const trimmed = value.trim();
  const url = URL.parse(trimmed);
  if (!url || !["http:", "https:"].includes(url.protocol) || url.href !== `${url.origin}/`) {
    return undefined;
  }
  return url.origin;
}

export function parseOriginList(value: string): string[] {
  const origins: string[] = [];
  for (const entry of value.split(",")) {
    const origin = parseHttpOrigin(entry);
    if (!origin) {
      throw new Error(`Invalid HTTP origin in WEB_ORIGIN: ${entry.trim() || "(empty)"}`);
    }
    if (!origins.includes(origin)) origins.push(origin);
  }
  if (!origins.length) {
    throw new Error("WEB_ORIGIN must contain at least one HTTP or HTTPS origin.");
  }
  return origins;
}

export function parseCookieDomain(value?: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return undefined;
  const normalized = trimmed.startsWith(".") ? trimmed.slice(1) : trimmed;
  if (!normalized || !cookieDomainPattern.test(normalized)) {
    throw new Error(
      `Invalid COOKIE_DOMAIN "${value}". Provide a domain such as "yourdomain.com" (without scheme, path, or port), or leave COOKIE_DOMAIN unset for localhost.`,
    );
  }
  return normalized;
}

export function validateCookieDomainCompatibility(
  webOrigins: readonly string[],
  apiOrigin: string,
  cookieDomain?: string,
) {
  if (!cookieDomain) return;
  const matchesDomain = (origin: string) => {
    const hostname = new URL(origin).hostname.toLowerCase();
    return hostname === cookieDomain || hostname.endsWith(`.${cookieDomain}`);
  };
  if (!matchesDomain(apiOrigin) || !webOrigins.every(matchesDomain)) {
    throw new Error(
      `COOKIE_DOMAIN (${cookieDomain}) must match or be a parent domain of API_ORIGIN and every WEB_ORIGIN.`,
    );
  }
}

const schema = Type.Object({
  NODE_ENV: Type.Optional(Type.String()),
  HOST: Type.String({ pattern: "\\S", default: "127.0.0.1" }),
  PORT: Type.Integer({ minimum: 1, maximum: 65535, default: 3001 }),
  WEB_ORIGIN: Type.String({ format: "http-origin-list", default: "http://localhost:3000" }),
  API_ORIGIN: Type.String({ format: "http-origin", default: "http://localhost:3001" }),
  COOKIE_DOMAIN: Type.Optional(Type.String()),
  MONGODB_URI: Type.String({ pattern: "^mongodb(?:\\+srv)?://[^\\s/?#]+/[^\\s/?#]+(?:\\?|$)" }),
  BETTER_AUTH_SECRET: Type.String({ minLength: 32, pattern: "\\S" }),
  GOOGLE_CLIENT_ID: requiredText,
  GOOGLE_CLIENT_SECRET: requiredText,
  R2_ACCOUNT_ID: Type.String({ pattern: "^[a-f0-9]{32}$" }),
  R2_ACCESS_KEY_ID: requiredText,
  R2_SECRET_ACCESS_KEY: requiredText,
  R2_BUCKET: requiredText,
  R2_UPLOADS_ENABLED: Type.Boolean({ default: false }),
});

export type Env = Static<typeof schema>;

declare module "fastify" {
  interface FastifyInstance {
    env: Env;
  }
}

export const envOptions: FastifyEnvOptions = {
  confKey: "env",
  schema,
  dotenv: true,
  ajv: {
    customOptions(ajv) {
      return ajv
        .addFormat("http-origin", (value: string) => parseHttpOrigin(value) !== undefined)
        .addFormat("http-origin-list", (value: string) => {
          const entries = value.split(",");
          return (
            entries.length > 0 && entries.every((entry) => parseHttpOrigin(entry) !== undefined)
          );
        });
    },
  },
};

export function normalizeAndValidateEnv(env: Env): Env {
  const cookieDomain = parseCookieDomain(env.COOKIE_DOMAIN);
  env.COOKIE_DOMAIN = cookieDomain;
  validateCookieDomainCompatibility(
    parseOriginList(env.WEB_ORIGIN),
    new URL(env.API_ORIGIN.trim()).origin,
    cookieDomain,
  );
  return env;
}

export const envPlugin = fp(
  async function envPlugin(app) {
    await app.register(fastifyEnv, envOptions);
    normalizeAndValidateEnv(app.env);
  },
  { name: "env" },
);
