import type { ReactNode } from "react";
import { ChatSessionProvider } from "@/components/chat/chat-session";
import { ChatShell } from "@/components/chat/chat-shell";

export default function ChatsLayout({ children }: { children: ReactNode }) {
  return (
    <ChatSessionProvider>
      <ChatShell>{children}</ChatShell>
    </ChatSessionProvider>
  );
}
