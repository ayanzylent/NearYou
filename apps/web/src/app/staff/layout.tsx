import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { SessionRenewal } from "@/components/auth/session-renewal";
import { StaffShell } from "@/components/staff/staff-shell";
import { getPageApi, requireStaffPage } from "@/lib/auth-server";
import { ApiError } from "@/lib/member-api";

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const { user } = await requireStaffPage();
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  const [reviewsCount, reportsCount] = await Promise.all([
    getPageApi<{ pending: number }>("admin/reviews/count").catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 403) redirect("/");
      return { pending: 0 };
    }),
    getPageApi<{ open: number }>("admin/chat-reports/count").catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 403) redirect("/");
      return { open: 0 };
    }),
  ]);

  return (
    <>
      <SessionRenewal />
      <StaffShell
        user={user}
        defaultOpen={defaultOpen}
        initialCounts={{
          pendingReviews: reviewsCount.pending,
          openReports: reportsCount.open,
        }}
      >
        {children}
      </StaffShell>
    </>
  );
}
