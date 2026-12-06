"use client";

import { authClient } from "@/lib/auth-client";

export function SessionRenewal() {
  authClient.useSession();
  return null;
}
