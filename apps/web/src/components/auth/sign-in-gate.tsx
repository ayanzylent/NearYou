"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { accountHomePath } from "@/lib/account-routes";
import { authClient } from "@/lib/auth-client";
import { SessionErrorState, SessionLoadingState } from "./session-guard-state";
import { SignInView } from "./sign-in-view";

export function SignInGate({ returnError = false }: { returnError?: boolean }) {
  const router = useRouter();
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const target = session ? accountHomePath(session.user.role, session.user.status) : undefined;

  useEffect(() => {
    if (target) router.replace(target);
  }, [router, target]);

  if (isPending || target) return <SessionLoadingState />;
  if (error && error.status !== 401) {
    return <SessionErrorState onRetry={() => void refetch()} />;
  }
  return <SignInView returnError={returnError} />;
}
