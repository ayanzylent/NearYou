import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { conversations, getConversation } from "@/components/chat/chat-data";
import { ConversationView } from "@/components/chat/conversation-view";

type ChatPageProps = { params: Promise<{ conversationId: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return conversations.map(({ id }) => ({ conversationId: id }));
}

async function resolveConversation(params: ChatPageProps["params"]) {
  const conversation = getConversation((await params).conversationId);
  if (!conversation) notFound();
  return conversation;
}

export async function generateMetadata({ params }: ChatPageProps): Promise<Metadata> {
  const { name } = await resolveConversation(params);
  return { title: `Chat with ${name}` };
}

export default async function ChatPage({ params }: ChatPageProps) {
  const conversation = await resolveConversation(params);
  return <ConversationView key={conversation.id} conversation={conversation} />;
}
