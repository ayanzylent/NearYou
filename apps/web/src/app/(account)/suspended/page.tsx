import type { Metadata } from "next";
import { SuspendedView } from "@/components/onboarding/suspended-view";

export const metadata: Metadata = { title: "Account suspended" };

export default function SuspendedPage() {
  return <SuspendedView />;
}
