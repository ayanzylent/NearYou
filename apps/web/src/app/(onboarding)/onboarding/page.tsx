import type { Metadata } from "next";
import { OnboardingProvider } from "@/components/onboarding/onboarding-draft";
import { OnboardingView } from "@/components/onboarding/onboarding-view";

export const metadata: Metadata = { title: "Set up your profile" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full flex-1 flex-col min-[768px]:max-w-[448px] min-[768px]:pt-6 min-[1024px]:max-w-[520px]">
      <OnboardingProvider>
        <OnboardingView />
      </OnboardingProvider>
    </main>
  );
}
