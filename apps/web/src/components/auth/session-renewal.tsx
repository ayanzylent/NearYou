"use client";

import { authClient } from "@/lib/auth";

export function SessionRenewal() {
  authClient.useSession();
  return null;
}
