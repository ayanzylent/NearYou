"use client";

import { useState } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/member-api";
import { loadOnboarding, type OnboardingSnapshot } from "./onboarding-api";
import { OnboardingProvider } from "./onboarding-draft";
import { OnboardingView } from "./onboarding-view";

export function OnboardingEntry({ initialSnapshot }: { initialSnapshot: OnboardingSnapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(false);

  function showSnapshot(next: OnboardingSnapshot) {
    if (next.nextStep === "approved") window.location.replace("/chats");
    setSnapshot(next);
  }

  async function checkStatus() {
    setChecking(true);
    setError(false);
    try {
      showSnapshot(await loadOnboarding());
    } catch (problem) {
      if (problem instanceof ApiError && (problem.status === 401 || problem.status === 403)) {
        window.location.replace("/");
        return;
      }
      setError(true);
    } finally {
      setChecking(false);
    }
  }

  const { nextStep } = snapshot;
  if (nextStep === "approved") return null;
  if (nextStep === "under-review" || nextStep === "restricted") {
    const pending = nextStep === "under-review";
    return (
      <section className="grid justify-items-center gap-4 py-10 text-center">
        <h1 className="text-2xl font-semibold">
          {pending ? "Your profile is under review" : "Your account is restricted"}
        </h1>
        <p className="text-muted-foreground">
          {pending
            ? "You can use Discover and Chats once your profile is approved."
            : "Member features are unavailable while your account is restricted."}
        </p>
        <Button variant="outline" disabled={checking} onClick={() => void checkStatus()}>
          {checking ? "Checking…" : "Check status"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            Couldn’t check your account status. Try again.
          </p>
        )}
        <SignOutButton />
      </section>
    );
  }

  return (
    <OnboardingProvider initialSnapshot={snapshot}>
      <OnboardingView initialSnapshot={snapshot} onStatusChange={showSnapshot} />
    </OnboardingProvider>
  );
}
