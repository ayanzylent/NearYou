import type { Metadata } from "next";
import { StaffHomeRedirect } from "@/components/staff/staff-entries";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage() {
  return <StaffHomeRedirect />;
}
