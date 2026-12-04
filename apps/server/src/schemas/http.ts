import { type TSchema, Type } from "@fastify/type-provider-typebox";
import type { FastifyContextConfig } from "fastify";

export const objectId = Type.String({ pattern: "^[a-f0-9]{24}$" });
export const idParams = Type.Object({ id: objectId });
export const isoDate = Type.String({ format: "date-time" });
export const revisionHeaders = Type.Object({
  "if-match": Type.Optional(Type.String({ pattern: '^"[0-9]{1,15}"$' })),
});
const requiredRevisionHeaders = Type.Required(revisionHeaders);

// Handlers return 428 when the revision precondition is missing.
export const revisionWriteDocs: FastifyContextConfig = {
  swaggerTransform: ({ schema, url }) => ({
    url,
    schema: { ...schema, headers: requiredRevisionHeaders },
  }),
};

export const paginationQuery = Type.Object(
  {
    cursor: Type.Optional(objectId),
    limit: Type.Optional(Type.String({ pattern: "^[1-9][0-9]?$" })),
  },
  { additionalProperties: false },
);
export const chatCursor = Type.Optional(
  Type.String({ minLength: 1, maxLength: 200, pattern: "^[a-zA-Z0-9_-]+$" }),
);
export const failureSchema = Type.Object({
  success: Type.Literal(false),
  error: Type.String(),
  statusCode: Type.Integer(),
});
export const errors = { "4xx": failureSchema, "5xx": failureSchema } as const;
export const mediaViewSchema = Type.Object({
  id: objectId,
  url: Type.String(),
  expiresAt: isoDate,
});

export function response<T extends TSchema>(data: T) {
  return {
    200: Type.Object({
      success: Type.Literal(true),
      data,
      statusCode: Type.Literal(200),
    }),
    ...errors,
  };
}
