"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";
import { SessionLoadingState } from "@/components/auth/session-guard-state";
import { AdminGate, useStaffSession } from "./staff-gate";

const DynamicProfileReviewsView = dynamic(
  () => import("./profile-reviews-view").then((module) => module.ProfileReviewsView),
  { loading: () => <SessionLoadingState /> },
);

const DynamicProfileReviewDetailView = dynamic(
  () => import("./profile-review-detail-view").then((module) => module.ProfileReviewDetailView),
  { loading: () => <SessionLoadingState /> },
);

const DynamicChatReportsView = dynamic(
  () => import("@/components/chat/chat-reports-view").then((module) => module.ChatReportsView),
  { loading: () => <SessionLoadingState /> },
);

const DynamicMemberModerationView = dynamic(
  () => import("./member-moderation-view").then((module) => module.MemberModerationView),
  { loading: () => <SessionLoadingState /> },
);

const DynamicStaffTeamView = dynamic(
  () => import("./staff-team-view").then((module) => module.StaffTeamView),
  { loading: () => <SessionLoadingState /> },
);

export function StaffHomeRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/staff/profile-reviews");
  }, [router]);
  return <SessionLoadingState />;
}

export function ProfileReviewsEntry() {
  return (
    <Suspense fallback={<SessionLoadingState />}>
      <DynamicProfileReviewsView />
    </Suspense>
  );
}

export function ProfileReviewDetailEntry({ reviewId }: { reviewId: string }) {
  return <DynamicProfileReviewDetailView reviewId={reviewId} />;
}

export function ChatReportsEntry() {
  const user = useStaffSession();
  return <DynamicChatReportsView userRole={user.role} />;
}

export function MemberModerationEntry() {
  return (
    <AdminGate>
      <Suspense fallback={<SessionLoadingState />}>
        <DynamicMemberModerationView />
      </Suspense>
    </AdminGate>
  );
}

export function StaffTeamEntry() {
  return (
    <AdminGate>
      <Suspense fallback={<SessionLoadingState />}>
        <DynamicStaffTeamView />
      </Suspense>
    </AdminGate>
  );
}
