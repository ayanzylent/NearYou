"use client";

import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import type { ConversationId } from "./chat-data";

type SentMessage = { id: number; text: string; time: string };
type ThreadState = { seen?: boolean; blocked?: boolean; sent?: readonly SentMessage[] };
type ChatSession = {
  threads: Partial<Record<ConversationId, ThreadState>>;
  markRead: (id: ConversationId) => void;
  send: (id: ConversationId, text: string) => void;
  block: (id: ConversationId) => void;
};

const ChatSessionContext = createContext<ChatSession | null>(null);

export function ChatSessionProvider({ children }: { children: ReactNode }) {
  const [threads, setThreads] = useState<ChatSession["threads"]>({});
  const nextId = useRef(0);

  const markRead = useCallback((id: ConversationId) => {
    setThreads((current) =>
      current[id]?.seen ? current : { ...current, [id]: { ...current[id], seen: true } },
    );
  }, []);

  function send(id: ConversationId, text: string) {
    const message = {
      id: ++nextId.current,
      text,
      time: new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(
        new Date(),
      ),
    };

    setThreads((current) => {
      const thread = current[id];
      if (thread?.blocked) return current;
      return {
        ...current,
        [id]: { ...thread, seen: true, sent: [...(thread?.sent ?? []), message] },
      };
    });
  }

  function block(id: ConversationId) {
    setThreads((current) => ({
      ...current,
      [id]: { ...current[id], seen: true, blocked: true },
    }));
  }

  return (
    <ChatSessionContext.Provider value={{ threads, markRead, send, block }}>
      {children}
    </ChatSessionContext.Provider>
  );
}

export function useChatSession() {
  const session = useContext(ChatSessionContext);
  if (!session) throw new Error("Chat screens must be inside ChatSessionProvider.");
  return session;
}
