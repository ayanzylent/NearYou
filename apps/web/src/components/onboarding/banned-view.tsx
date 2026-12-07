"use client";

import { appConstants } from "@nearyou/constants";
import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SessionErrorState, SessionLoadingState } from "@/components/auth/session-guard-state";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { accountHomePath } from "@/lib/account-routes";
import { authClient } from "@/lib/auth-client";

export function BannedView() {
  const router = useRouter();
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const unauthorized = !isPending && !session && (!error || error.status === 401);
  const mismatchTarget =
    session && session.user.status !== "banned"
      ? accountHomePath(session.user.role, session.user.status)
      : undefined;
  const redirectTarget = unauthorized ? "/" : mismatchTarget;

  useEffect(() => {
    if (redirectTarget) router.replace(redirectTarget);
  }, [redirectTarget, router]);

  if (isPending || redirectTarget) return <SessionLoadingState />;
  if (error && !session) return <SessionErrorState onRetry={() => void refetch()} />;

  return (
    <section aria-labelledby="banned-status-title" className="flex flex-1 flex-col pt-6">
      <div className="my-auto space-y-4 rounded-2xl border border-border bg-card p-6 text-center">
        <span
          aria-hidden="true"
          className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive"
        >
          <Ban className="size-5" />
        </span>
        <div className="space-y-2">
          <Badge variant="destructive">Account banned</Badge>
          <h1
            id="banned-status-title"
            className="text-[1.625rem] leading-[1.2] font-semibold tracking-[-0.04em]"
          >
            Your account is banned
          </h1>
          <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
            This account has been permanently blocked from using {appConstants.name}.
          </p>
        </div>
      </div>

      <footer className="pt-6 pb-[max(24px,env(safe-area-inset-bottom))] text-center">
        <SignOutButton />
      </footer>
    </section>
  );
}
