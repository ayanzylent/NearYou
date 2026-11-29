import { type Static, Type } from "@fastify/type-provider-typebox";
import type { Constants } from "../../plugins/constants.plugin.js";
import { objectId } from "../../schemas/http.js";

export function createAccountModerationSchemas({
  accountStates,
  staffStates,
}: Constants["account"]) {
  return {
    statusBody: Type.Object(
      { status: Type.Enum([...staffStates, "restore"]) },
      { additionalProperties: false },
    ),
    statusResponse: Type.Object({ id: objectId, status: Type.Enum(accountStates) }),
  };
}

export type StatusAction = Static<ReturnType<typeof createAccountModerationSchemas>["statusBody"]>;
