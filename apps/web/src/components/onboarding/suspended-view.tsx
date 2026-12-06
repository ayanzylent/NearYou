"use client";

import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SessionErrorState, SessionLoadingState } from "@/components/auth/session-guard-state";
import { Badge } from "@/components/ui/badge";
import { accountHomePath, onboardingSnapshotRoute } from "@/lib/account-routes";
import { authClient } from "@/lib/auth-client";
import { loadOnboarding } from "./onboarding-api";
import { formatCheckedTime, StatusFooter } from "./status-footer";

export function SuspendedView() {
  const router = useRouter();
  const { data: session, isPending, error: sessionError, refetch } = authClient.useSession();
  const [allowed, setAllowed] = useState(false);
  const [verifyError, setVerifyError] = useState(false);
  const [verifyAttempt, setVerifyAttempt] = useState(0);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string>();

  // biome-ignore lint/correctness/useExhaustiveDependencies: verifyAttempt explicitly retries fallback verification.
  useEffect(() => {
    if (isPending) return;
    if (!session) {
      if (!sessionError || sessionError.status === 401) router.replace("/");
      return;
    }
    const home = accountHomePath(session.user.role, session.user.status);
    if (home === "/suspended") {
      setAllowed(true);
      setVerifyError(false);
      return;
    }
    if (session.user.role !== "member") {
      router.replace(home);
      return;
    }
    let active = true;
    setAllowed(false);
    setVerifyError(false);
    void loadOnboarding()
      .then((snapshot) => {
        if (!active) return;
        if (snapshot.nextStep === "restricted") {
          setAllowed(true);
        } else {
          router.replace(onboardingSnapshotRoute(snapshot));
        }
      })
      .catch(() => {
        if (active) setVerifyError(true);
      });
    return () => {
      active = false;
    };
  }, [isPending, router, session, sessionError, verifyAttempt]);

  async function checkStatus() {
    setChecking(true);
    setCheckError(false);
    try {
      const { data, error } = await authClient.getSession();
      if (error) {
        if (error.status === 401) {
          router.replace("/");
          return;
        }
        throw error;
      }
      if (!data?.user) {
        router.replace("/");
        return;
      }
      const nextRoute = accountHomePath(data.user.role, data.user.status);
      if (nextRoute !== "/suspended") {
        await refetch();
        router.replace(nextRoute);
        return;
      }
      setLastCheckedAt(formatCheckedTime());
    } catch {
      setCheckError(true);
    } finally {
      setChecking(false);
    }
  }

  if (isPending) return <SessionLoadingState />;
  if (!session && sessionError && sessionError.status !== 401) {
    return <SessionErrorState onRetry={() => void refetch()} />;
  }
  if (verifyError) {
    return <SessionErrorState onRetry={() => setVerifyAttempt((count) => count + 1)} />;
  }
  if (!allowed) return <SessionLoadingState />;

  return (
    <section aria-labelledby="suspended-status-title" className="flex flex-1 flex-col pt-6">
      <div className="my-auto space-y-4 rounded-2xl border border-border bg-card p-6 text-center">
        <span
          aria-hidden="true"
          className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive"
        >
          <Lock className="size-5" />
        </span>
        <div className="space-y-2">
          <Badge variant="destructive">Account suspended</Badge>
          <h1
            id="suspended-status-title"
            className="text-[1.625rem] leading-[1.2] font-semibold tracking-[-0.04em]"
          >
            Your account is suspended
          </h1>
          <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
            Account access is temporarily paused while your account is suspended. Check again later
            or sign out.
          </p>
        </div>
      </div>

      <StatusFooter
        checking={checking}
        error={checkError}
        lastCheckedAt={lastCheckedAt}
        pendingLabel="still suspended"
        onCheckStatus={() => void checkStatus()}
      />
    </section>
  );
}
