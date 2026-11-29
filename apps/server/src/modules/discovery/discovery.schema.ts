import { Type } from "@fastify/type-provider-typebox";
import { chatCursor } from "../../schemas/http.js";

export const discoveryQuery = Type.Object({ cursor: chatCursor }, { additionalProperties: false });
