import type { Metadata } from "next";
import { PendingReviewView } from "@/components/onboarding/pending-review-view";

export const metadata: Metadata = { title: "Profile under review" };

export default function ReviewPage() {
  return <PendingReviewView />;
}
