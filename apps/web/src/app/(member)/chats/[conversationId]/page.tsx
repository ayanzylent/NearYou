import type { Metadata } from "next";
import { ConversationView } from "@/components/chat/conversation-view";
import { requireMemberPage } from "@/lib/auth-server";

type ChatPageProps = { params: Promise<{ conversationId: string }> };

export const metadata: Metadata = { title: "Conversation" };

export default async function ChatPage({ params }: ChatPageProps) {
  await requireMemberPage();
  const { conversationId } = await params;
  return <ConversationView key={conversationId} id={conversationId} />;
}
