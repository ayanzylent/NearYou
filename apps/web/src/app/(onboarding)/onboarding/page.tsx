import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SessionRenewal } from "@/components/auth/session-renewal";
import { OnboardingEntry } from "@/components/onboarding/onboarding-entry";
import { accountHome, getPageOnboarding, requirePageSession } from "@/lib/auth-server";

export const metadata: Metadata = { title: "Set up your profile" };

export default async function OnboardingPage() {
  const session = await requirePageSession();
  if (session.user.role !== "member") redirect(accountHome(session));
  const snapshot = await getPageOnboarding();
  if (snapshot.nextStep === "approved") redirect("/chats");
  return (
    <main className="mx-auto flex w-full flex-1 flex-col min-[768px]:max-w-[448px] min-[768px]:pt-6 min-[1024px]:max-w-[520px]">
      <SessionRenewal />
      <OnboardingEntry initialSnapshot={snapshot} />
    </main>
  );
}
