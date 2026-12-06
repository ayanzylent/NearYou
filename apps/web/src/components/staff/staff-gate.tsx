"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect } from "react";
import { SessionErrorState, SessionLoadingState } from "@/components/auth/session-guard-state";
import { accountHomePath } from "@/lib/account-routes";
import { authClient, type ClientSessionUser } from "@/lib/auth-client";

const StaffSessionContext = createContext<ClientSessionUser | null>(null);

export function useStaffSession() {
  const user = useContext(StaffSessionContext);
  if (!user) throw new Error("Staff routes require StaffGate");
  return user;
}

const DynamicStaffShell = dynamic(
  () => import("./staff-shell").then((module) => module.StaffShell),
  { loading: () => <SessionLoadingState fullScreen /> },
);

export function StaffGate({
  defaultOpen,
  children,
}: {
  defaultOpen: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const unauthorized = !isPending && !session && (!error || error.status === 401);
  const wrongHome =
    session && (session.user.role === "member" || session.user.status !== "active")
      ? accountHomePath(session.user.role, session.user.status)
      : undefined;
  const redirectTarget = unauthorized ? "/" : wrongHome;

  useEffect(() => {
    if (redirectTarget) router.replace(redirectTarget);
  }, [redirectTarget, router]);

  if (isPending || redirectTarget) return <SessionLoadingState fullScreen />;
  if (error && !session) {
    return <SessionErrorState fullScreen onRetry={() => void refetch()} />;
  }
  if (!session) return <SessionLoadingState fullScreen />;

  return (
    <StaffSessionContext.Provider value={session.user}>
      <DynamicStaffShell user={session.user} defaultOpen={defaultOpen}>
        {children}
      </DynamicStaffShell>
    </StaffSessionContext.Provider>
  );
}

export function AdminGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const user = useStaffSession();

  useEffect(() => {
    if (user.role !== "admin") router.replace("/staff/profile-reviews");
  }, [router, user.role]);

  if (user.role !== "admin") return <SessionLoadingState />;
  return <>{children}</>;
}
