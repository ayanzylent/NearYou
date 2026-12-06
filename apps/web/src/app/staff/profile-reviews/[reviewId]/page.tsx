import type { Metadata } from "next";
import { ProfileReviewDetailEntry } from "@/components/staff/staff-entries";

export const metadata: Metadata = { title: "Profile review" };

export default async function ProfileReviewPage({
  params,
}: {
  params: Promise<{ reviewId: string }>;
}) {
  const { reviewId } = await params;
  return <ProfileReviewDetailEntry reviewId={reviewId} />;
}
