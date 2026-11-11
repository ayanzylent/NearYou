import { type Static, Type } from "@fastify/type-provider-typebox";
import { accountStates, staffStates } from "../../constants/domain.js";
import { objectId } from "../../schemas/http.js";

export const statusBody = Type.Object(
  { status: Type.Enum([...staffStates, "restore"]) },
  { additionalProperties: false },
);
export const statusResponse = Type.Object({
  id: objectId,
  status: Type.Enum(accountStates),
});

export type StatusAction = Static<typeof statusBody>;
