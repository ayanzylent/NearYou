import { Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { objectId } from "../../schemas/http.js";

export const staffListQuery = Type.Object(
  { cursor: Type.Optional(objectId) },
  { additionalProperties: false },
);
export function createAddStaffBody(maxEmailLength: number) {
  return Type.Object(
    { email: Type.String({ minLength: 1, maxLength: maxEmailLength }) },
    { additionalProperties: false },
  );
}

export function createStaffResponseSchemas({ staffRoles, accountStates }: Constants["account"]) {
  const staffAccount = Type.Object({
    id: objectId,
    name: Type.String(),
    email: Type.String(),
    role: Type.Enum(staffRoles),
    status: Type.Enum(accountStates),
  });
  return {
    staffAccount,
    staffListResponse: Type.Object({
      items: Type.Array(staffAccount),
      nextCursor: Type.Optional(objectId),
    }),
  };
}
