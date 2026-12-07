"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { OnboardingProvider } from "@/components/onboarding/onboarding-draft";
import { Button } from "@/components/ui/button";
import { type AccountSnapshot, loadAccount } from "./account-api";

type AccountContextValue = {
  snapshot: AccountSnapshot;
  setSnapshot: (next: AccountSnapshot) => void;
  reload: () => void;
};

const AccountContext = createContext<AccountContextValue | null>(null);

export function useAccount() {
  const value = useContext(AccountContext);
  if (!value) throw new Error("Account routes require AccountProvider");
  return value;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<AccountSnapshot>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  const refreshMedia = useCallback(async () => {
    const fresh = await loadAccount().catch(() => null);
    if (fresh) {
      setSnapshot((current) =>
        current ? { ...current, profilePicture: fresh.profilePicture, media: fresh.media } : fresh,
      );
    }
    return fresh;
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt explicitly reloads the account snapshot.
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    setSnapshot(undefined);
    void loadAccount(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setSnapshot(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [attempt]);

  if (error) {
    return (
      <section className="grid min-h-full place-content-center justify-items-center gap-3 p-6 text-center">
        <p role="alert">Couldn’t load your account details.</p>
        <Button variant="outline" onClick={reload}>
          Try again
        </Button>
      </section>
    );
  }

  if (!snapshot) {
    return (
      <p role="status" className="grid min-h-full place-items-center p-6 text-muted-foreground">
        Loading account…
      </p>
    );
  }

  return (
    <AccountContext.Provider value={{ snapshot, setSnapshot, reload }}>
      <OnboardingProvider
        key={`${snapshot.id}:${attempt}`}
        initialSnapshot={snapshot}
        refreshSnapshot={refreshMedia}
      >
        {children}
      </OnboardingProvider>
    </AccountContext.Provider>
  );
}
