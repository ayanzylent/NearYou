import type { Metadata } from "next";
import { EmptyConversation } from "@/components/chat/empty-conversation";
import { requireMemberPage } from "@/lib/auth-server";

export const metadata: Metadata = { title: "Chats" };

export default async function ChatsPage() {
  await requireMemberPage();
  return <EmptyConversation />;
}
