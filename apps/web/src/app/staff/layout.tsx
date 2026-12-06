import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { StaffGate } from "@/components/staff/staff-gate";

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  return <StaffGate defaultOpen={defaultOpen}>{children}</StaffGate>;
}
