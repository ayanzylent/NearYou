import { Type } from "@fastify/type-provider-typebox";
import { Compile } from "typebox/compile";

const requiredText = Type.String({ minLength: 1 });
const integrationSchema = Type.Object({
  MONGODB_URI: Type.String({ pattern: "^mongodb(?:\\+srv)?://[^/?#]+/[^/?#]+(?:\\?|$)" }),
  BETTER_AUTH_SECRET: Type.String({ minLength: 32 }),
  GOOGLE_CLIENT_ID: requiredText,
  GOOGLE_CLIENT_SECRET: requiredText,
  R2_ACCOUNT_ID: Type.String({ pattern: "^[a-f0-9]{32}$" }),
  R2_ACCESS_KEY_ID: requiredText,
  R2_SECRET_ACCESS_KEY: requiredText,
  R2_BUCKET: requiredText,
  LAUNCH_NEIGHBORHOOD: requiredText,
});
const serverSchema = Type.Object({
  HOST: requiredText,
  PORT: Type.Integer({ minimum: 1, maximum: 65535 }),
  WEB_ORIGIN: requiredText,
});
const integrationValidator = Compile(integrationSchema);
const serverValidator = Compile(serverSchema);

export interface IntegrationConfig {
  mongoUri: string;
  authSecret: string;
  googleClientId: string;
  googleClientSecret: string;
  r2AccountId: string;
  r2AccessKeyId: string;
  r2SecretAccessKey: string;
  r2Bucket: string;
  launchNeighborhood: string;
}

export interface ServerConfig {
  host: string;
  port: number;
  webOrigin: string;
  integration?: IntegrationConfig;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = env.PORT ?? "3001";
  const server = {
    HOST: env.HOST?.trim() ?? "127.0.0.1",
    PORT: /^\d+$/.test(port) ? Number(port) : Number.NaN,
    WEB_ORIGIN: env.WEB_ORIGIN ?? "http://localhost:3000",
  };
  if (!serverValidator.Check(server)) {
    throw new Error("Invalid HOST, PORT or WEB_ORIGIN.");
  }

  const url = URL.parse(server.WEB_ORIGIN);
  if (!url || !["http:", "https:"].includes(url.protocol) || url.href !== `${url.origin}/`) {
    throw new Error("WEB_ORIGIN must be an HTTP or HTTPS origin.");
  }
  const config: ServerConfig = { host: server.HOST, port: server.PORT, webOrigin: url.origin };
  if (!Object.keys(integrationSchema.properties).some((key) => env[key] !== undefined)) {
    return config;
  }

  const integration = {
    MONGODB_URI: env.MONGODB_URI ?? "",
    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET ?? "",
    GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID ?? "",
    GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET ?? "",
    R2_ACCOUNT_ID: env.R2_ACCOUNT_ID ?? "",
    R2_ACCESS_KEY_ID: env.R2_ACCESS_KEY_ID ?? "",
    R2_SECRET_ACCESS_KEY: env.R2_SECRET_ACCESS_KEY ?? "",
    R2_BUCKET: env.R2_BUCKET ?? "",
    LAUNCH_NEIGHBORHOOD: env.LAUNCH_NEIGHBORHOOD?.trim() ?? "",
  };
  if (!integrationValidator.Check(integration)) {
    throw new Error("Invalid onboarding environment. Check apps/server/.env.example.");
  }
  config.integration = {
    mongoUri: integration.MONGODB_URI,
    authSecret: integration.BETTER_AUTH_SECRET,
    googleClientId: integration.GOOGLE_CLIENT_ID,
    googleClientSecret: integration.GOOGLE_CLIENT_SECRET,
    r2AccountId: integration.R2_ACCOUNT_ID,
    r2AccessKeyId: integration.R2_ACCESS_KEY_ID,
    r2SecretAccessKey: integration.R2_SECRET_ACCESS_KEY,
    r2Bucket: integration.R2_BUCKET,
    launchNeighborhood: integration.LAUNCH_NEIGHBORHOOD,
  };
  return config;
}
