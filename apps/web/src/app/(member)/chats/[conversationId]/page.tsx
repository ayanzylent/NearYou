import type { Metadata } from "next";
import { ConversationView } from "@/components/chat/conversation-view";

type ChatPageProps = { params: Promise<{ conversationId: string }> };

export const metadata: Metadata = { title: "Conversation" };

export default async function ChatPage({ params }: ChatPageProps) {
  const { conversationId } = await params;
  return <ConversationView key={conversationId} id={conversationId} />;
}
