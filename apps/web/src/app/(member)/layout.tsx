import type { ReactNode } from "react";
import { SessionRenewal } from "@/components/auth/session-renewal";
import { MemberShell } from "@/components/chat/member-shell";
import { requireMemberPage } from "@/lib/auth-server";

export default async function MemberLayout({ children }: { children: ReactNode }) {
  await requireMemberPage();
  return (
    <>
      <SessionRenewal />
      <MemberShell>{children}</MemberShell>
    </>
  );
}
