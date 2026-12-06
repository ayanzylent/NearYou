"use client";

import { displayTimeZone } from "@dating/constants";
import { useState } from "react";
import { ApiError } from "@/lib/member-api";
import { loadOnboarding, type OnboardingSnapshot } from "./onboarding-api";
import { OnboardingProvider } from "./onboarding-draft";
import { OnboardingStatusView, type StatusSnapshot } from "./onboarding-status";
import { OnboardingView } from "./onboarding-view";

const checkedTimeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: displayTimeZone,
});

export function OnboardingEntry({ initialSnapshot }: { initialSnapshot: OnboardingSnapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string>();

  function showSnapshot(next: OnboardingSnapshot) {
    if (next.nextStep === "approved") window.location.replace("/chats");
    if (next.nextStep !== "under-review" && next.nextStep !== "restricted") {
      setLastCheckedAt(undefined);
    }
    setSnapshot(next);
  }

  async function checkStatus() {
    setChecking(true);
    setError(false);
    try {
      const next = await loadOnboarding();
      showSnapshot(next);
      if (next.nextStep === "under-review" || next.nextStep === "restricted") {
        setLastCheckedAt(checkedTimeFormat.format(new Date()));
      }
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

  async function refreshPhoto() {
    try {
      showSnapshot(await loadOnboarding());
    } catch {
      // Keep the fallback monogram if silent presigned-URL refresh fails.
    }
  }

  if (snapshot.nextStep === "approved") return null;

  function renderStatus(statusSnapshot: StatusSnapshot) {
    return (
      <OnboardingStatusView
        snapshot={statusSnapshot}
        checking={checking}
        error={error}
        lastCheckedAt={lastCheckedAt}
        onCheckStatus={() => void checkStatus()}
        onRefreshPhoto={() => void refreshPhoto()}
      />
    );
  }

  if (snapshot.nextStep === "restricted") return renderStatus(snapshot);
  if (snapshot.nextStep === "under-review") {
    return renderStatus({ ...snapshot, nextStep: snapshot.nextStep });
  }

  return (
    <OnboardingProvider initialSnapshot={snapshot}>
      <OnboardingView initialSnapshot={snapshot} onStatusChange={showSnapshot} />
    </OnboardingProvider>
  );
}
