"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SessionErrorState, SessionLoadingState } from "@/components/auth/session-guard-state";
import { accountHomePath, onboardingSnapshotRoute } from "@/lib/account-routes";
import { authClient } from "@/lib/auth-client";
import { ApiError } from "@/lib/member-api";
import { type EditableSnapshot, loadOnboarding, type OnboardingSnapshot } from "./onboarding-api";
import { OnboardingProvider } from "./onboarding-draft";
import { OnboardingView } from "./onboarding-view";

export function OnboardingEntry() {
  const router = useRouter();
  const { data: session, isPending, error: sessionError, refetch } = authClient.useSession();
  const [snapshot, setSnapshot] = useState<EditableSnapshot>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt explicitly retries onboarding load.
  useEffect(() => {
    if (isPending) return;
    if (!session) {
      if (!sessionError || sessionError.status === 401) router.replace("/");
      return;
    }
    const home = accountHomePath(session.user.role, session.user.status);
    if (home !== "/onboarding") {
      router.replace(home);
      return;
    }

    let active = true;
    setLoadError(false);
    void loadOnboarding()
      .then((next) => {
        if (!active) return;
        if (
          next.nextStep === "restricted" ||
          next.nextStep === "under-review" ||
          next.nextStep === "approved"
        ) {
          void refetch().finally(() => {
            if (active) router.replace(onboardingSnapshotRoute(next));
          });
          return;
        }
        setSnapshot({ ...next, nextStep: next.nextStep });
      })
      .catch((problem: unknown) => {
        if (!active) return;
        if (problem instanceof ApiError && problem.status === 401) {
          router.replace("/");
          return;
        }
        if (problem instanceof ApiError && problem.status === 403) {
          void authClient.getSession().then(({ data }) => {
            if (!active) return;
            if (!data?.user) {
              router.replace("/");
              return;
            }
            void refetch().finally(() => {
              if (active) router.replace(accountHomePath(data.user.role, data.user.status));
            });
          });
          return;
        }
        setLoadError(true);
      });

    return () => {
      active = false;
    };
  }, [attempt, isPending, refetch, router, session, sessionError]);

  async function handleStatusChange(next: OnboardingSnapshot) {
    const target = onboardingSnapshotRoute(next);
    if (target !== "/onboarding") {
      await refetch().catch(() => undefined);
      router.replace(target);
      return;
    }
    if (
      next.nextStep !== "restricted" &&
      next.nextStep !== "under-review" &&
      next.nextStep !== "approved"
    ) {
      setSnapshot({ ...next, nextStep: next.nextStep });
    }
  }

  async function handleRestricted() {
    try {
      const { data } = await authClient.getSession();
      if (!data?.user) {
        router.replace("/");
        return;
      }
      await refetch().catch(() => undefined);
      router.replace(accountHomePath(data.user.role, data.user.status));
    } catch {
      router.replace("/suspended");
    }
  }

  if (isPending) return <SessionLoadingState />;
  if (!session && sessionError && sessionError.status !== 401) {
    return <SessionErrorState onRetry={() => void refetch()} />;
  }
  if (loadError) {
    return (
      <SessionErrorState
        message="Couldn’t load your profile setup."
        onRetry={() => setAttempt((count) => count + 1)}
      />
    );
  }
  if (!snapshot) return <SessionLoadingState />;

  return (
    <OnboardingProvider initialSnapshot={snapshot}>
      <OnboardingView
        initialSnapshot={snapshot}
        onStatusChange={(next) => void handleStatusChange(next)}
        onRestricted={() => void handleRestricted()}
      />
    </OnboardingProvider>
  );
}
