import { type TSchema, Type } from "@fastify/type-provider-typebox";

export const objectId = Type.String({ pattern: "^[a-f0-9]{24}$" });
export const idParams = Type.Object({ id: objectId });
export const isoDate = Type.String({ format: "date-time" });
export const paginationQuery = Type.Object(
  {
    cursor: Type.Optional(objectId),
    limit: Type.Optional(Type.String({ pattern: "^[1-9][0-9]?$" })),
  },
  { additionalProperties: false },
);
export const failureSchema = Type.Object({
  success: Type.Literal(false),
  error: Type.String(),
  statusCode: Type.Integer(),
});
export const errors = { "4xx": failureSchema, "5xx": failureSchema } as const;
export const imageResponse = { 200: Type.Unknown(), ...errors } as const;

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
