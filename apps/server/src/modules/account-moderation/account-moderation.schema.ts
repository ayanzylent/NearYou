import { type Static, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { isoDate, objectId } from "../../schemas/http.js";

export function createAccountModerationSchemas({
  account,
  staff,
}: Pick<Constants, "account" | "staff">) {
  const { accountStates, staffStates } = account;
  const moderatedUser = Type.Object({
    id: objectId,
    name: Type.String(),
    email: Type.String(),
    status: Type.Enum(accountStates),
    updatedAt: Type.Optional(isoDate),
    photoUrl: Type.Optional(Type.String()),
    photoExpiresAt: Type.Optional(isoDate),
  });
  return {
    userListQuery: Type.Object(
      {
        cursor: Type.Optional(objectId),
        status: Type.Optional(Type.Enum(accountStates)),
        q: Type.Optional(Type.String({ minLength: 1, maxLength: staff.maxUserSearchLength })),
        limit: Type.Optional(Type.String({ pattern: "^(?:[1-9]|[1-4][0-9]|50)$" })),
      },
      { additionalProperties: false },
    ),
    userListResponse: Type.Object({
      items: Type.Array(moderatedUser),
      nextCursor: Type.Optional(objectId),
    }),
    statusBody: Type.Object(
      { status: Type.Enum([...staffStates, "restore"]) },
      { additionalProperties: false },
    ),
    statusResponse: Type.Object({ id: objectId, status: Type.Enum(accountStates) }),
  };
}

export type UserListQuery = Static<
  ReturnType<typeof createAccountModerationSchemas>["userListQuery"]
>;
export type StatusAction = Static<ReturnType<typeof createAccountModerationSchemas>["statusBody"]>;
