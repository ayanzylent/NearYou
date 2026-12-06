import type { Metadata } from "next";
import { MemberModerationEntry } from "@/components/staff/staff-entries";

export const metadata: Metadata = { title: "Member moderation" };

export default function StaffUsersPage() {
  return <MemberModerationEntry />;
}
