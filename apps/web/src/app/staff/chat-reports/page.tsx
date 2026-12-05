import type { Metadata } from "next";
import { ChatReportsView } from "@/components/chat/chat-reports-view";
import { requireStaffPage } from "@/lib/auth-server";

export const metadata: Metadata = { title: "Chat reports" };

export default async function ChatReportsPage() {
  const { user } = await requireStaffPage();
  return <ChatReportsView userRole={user.role} />;
}
