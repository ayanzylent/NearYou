import type { Metadata } from "next";
import { EmptyConversation } from "@/components/chat/empty-conversation";

export const metadata: Metadata = { title: "Chats" };

export default function ChatsPage() {
  return <EmptyConversation />;
}
