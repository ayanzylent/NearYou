import type { Metadata } from "next";
import { ProfileReviewsEntry } from "@/components/staff/staff-entries";

export const metadata: Metadata = { title: "Profile reviews" };

export default function ProfileReviewsPage() {
  return <ProfileReviewsEntry />;
}
