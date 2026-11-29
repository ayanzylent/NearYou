import Link from "next/link";
import type { ReactNode } from "react";
import { SessionRenewal } from "@/components/auth/session-renewal";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { requireStaffPage } from "@/lib/auth-server";

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const { user } = await requireStaffPage();
  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-6 sm:px-8">
      <SessionRenewal />
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <nav
          aria-label="Staff tools"
          className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium"
        >
          <Link className="hover:underline" href="/staff/profile-reviews" prefetch={false}>
            Profile reviews
          </Link>
          <Link className="hover:underline" href="/staff/chat-reports" prefetch={false}>
            Chat reports
          </Link>
          {user.role === "admin" && (
            <Link className="hover:underline" href="/staff/team" prefetch={false}>
              Manage staff
            </Link>
          )}
        </nav>
        <SignOutButton />
      </header>
      {children}
    </div>
  );
}
