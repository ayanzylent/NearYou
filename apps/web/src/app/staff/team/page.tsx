import type { Metadata } from "next";
import { StaffTeamEntry } from "@/components/staff/staff-entries";

export const metadata: Metadata = { title: "Manage staff" };

export default function StaffTeamPage() {
  return <StaffTeamEntry />;
}
