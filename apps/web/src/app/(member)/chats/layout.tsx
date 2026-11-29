import type { ReactNode } from "react";
import { ChatShell } from "@/components/chat/chat-shell";

export default function ChatsLayout({ children }: { children: ReactNode }) {
  return <ChatShell>{children}</ChatShell>;
}
