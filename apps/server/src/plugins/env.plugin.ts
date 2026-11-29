import fastifyEnv, { type FastifyEnvOptions } from "@fastify/env";
import { type Static, Type } from "@fastify/type-provider-typebox";
import fp from "fastify-plugin";

const requiredText = Type.String({ pattern: "\\S" });
const schema = Type.Object({
  NODE_ENV: Type.Optional(Type.String()),
  HOST: Type.String({ pattern: "\\S", default: "127.0.0.1" }),
  PORT: Type.Integer({ minimum: 1, maximum: 65535, default: 3001 }),
  WEB_ORIGIN: Type.String({ format: "http-origin", default: "http://localhost:3000" }),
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
      return ajv.addFormat("http-origin", (value: string) => {
        const url = URL.parse(value);
        return !!url && ["http:", "https:"].includes(url.protocol) && url.href === `${url.origin}/`;
      });
    },
  },
};

export const envPlugin = fp(
  async function envPlugin(app) {
    await app.register(fastifyEnv, envOptions);
  },
  { name: "env" },
);
