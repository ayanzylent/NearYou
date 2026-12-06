import type { Metadata } from "next";
import { BannedView } from "@/components/onboarding/banned-view";

export const metadata: Metadata = { title: "Account banned" };

export default function BannedPage() {
  return <BannedView />;
}
