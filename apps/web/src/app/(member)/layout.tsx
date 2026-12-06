import type { ReactNode } from "react";
import { SessionRenewal } from "@/components/auth/session-renewal";
import { MemberShell } from "@/components/chat/member-shell";

export default function MemberLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SessionRenewal />
      <MemberShell>{children}</MemberShell>
    </>
  );
}
