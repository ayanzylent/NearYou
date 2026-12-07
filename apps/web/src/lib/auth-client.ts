"use client";

import { accountStates, roles } from "@nearyou/constants";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [
    inferAdditionalFields({
      user: {
        role: { type: [...roles], required: true, input: false },
        status: { type: [...accountStates], required: true, input: false },
      },
    }),
  ],
});

export type ClientSessionUser = typeof authClient.$Infer.Session.user;
