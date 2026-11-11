"use client";

import { ArrowLeft, Ban, Heart } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { BlockConversation } from "./block-conversation";
import { ChatAvatar } from "./chat-avatar";
import type { Conversation } from "./chat-data";
import { useChatSession } from "./chat-session";
import { MessageComposer } from "./message-composer";

function MessageBubbles({
  lines,
  outgoing,
  time,
  speaker,
}: {
  lines: readonly string[];
  outgoing: boolean;
  time: string;
  speaker: string;
}) {
  return (
    <li className={`flex min-w-0 flex-col gap-1 ${outgoing ? "items-end" : "items-start"}`}>
      <span className="sr-only">{speaker}:</span>
      {lines.map((line, index) => (
        <p
          // History groups contain fixed lines in chronological order.
          // biome-ignore lint/suspicious/noArrayIndexKey: Lines never move within a message group.
          key={index}
          className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-base leading-relaxed wrap-anywhere whitespace-pre-wrap sm:max-w-[80%] ${outgoing ? "rounded-br-md bg-primary/15" : "rounded-bl-md bg-muted"}`}
        >
          {line}
        </p>
      ))}
      <span className="px-1 text-xs text-muted-foreground">{time}</span>
    </li>
  );
}

export function ConversationView({ conversation }: { conversation: Conversation }) {
  const { id, name, neighborhood, day, messages } = conversation;
  const { threads, send, block } = useChatSession();
  const state = threads[id];
  const sent = state?.sent;
  const messageCount = messages.length + (sent?.length ?? 0);
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = scroll.current;
    if (panel && messageCount > 0) panel.scrollTop = panel.scrollHeight;
  }, [messageCount]);

  return (
    <section
      aria-labelledby="conversation-title"
      className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto]"
    >
      <header className="flex flex-wrap items-center gap-2 border-b px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-5 lg:px-6">
        <Button
          variant="ghost"
          size="icon"
          asChild
          className="size-[44px] shrink-0 text-muted-foreground lg:hidden"
        >
          <Link href="/chats" aria-label="Back to chats">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <div className="flex min-w-[min(7rem,100%)] flex-1 items-center gap-2.5">
          <ChatAvatar conversation={conversation} size={40} />
          <div className="min-w-0">
            <h1
              ref={heading}
              tabIndex={-1}
              id="conversation-title"
              className="text-lg leading-tight font-semibold wrap-anywhere"
            >
              {name}
            </h1>
            <p className="mt-0.5 text-sm leading-snug wrap-anywhere text-muted-foreground">
              {neighborhood}
            </p>
          </div>
        </div>
        <BlockConversation
          name={name}
          blocked={state?.blocked}
          onBlock={() => block(id)}
          heading={heading}
        />
      </header>
      <div
        ref={scroll}
        role="log"
        aria-label={`Messages with ${name}`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll the chat history.
        tabIndex={0}
        className="min-h-0 overflow-y-auto overscroll-contain scrollbar-thin focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <div className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6 lg:py-7">
          <div className="mb-5 text-center">
            <span className="mx-auto grid size-9 place-items-center rounded-full bg-primary/10 text-primary">
              <Heart className="size-4" aria-hidden="true" />
            </span>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              You both accepted this introduction.
            </p>
          </div>
          <p className="mb-4 text-center">
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
              {day}
            </span>
          </p>
          <ol className="space-y-3">
            {messages.map(({ lines, direction, time }) => (
              <MessageBubbles
                key={time}
                lines={lines}
                outgoing={direction === "outgoing"}
                time={time}
                speaker={direction === "outgoing" ? "You" : name}
              />
            ))}
            {sent && sent.length > 0 && day !== "Today" && (
              <li className="text-center">
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                  Today
                </span>
              </li>
            )}
            {sent?.map((message) => (
              <MessageBubbles
                key={message.id}
                lines={[message.text]}
                outgoing
                time={message.time}
                speaker="You"
              />
            ))}
          </ol>
        </div>
      </div>
      {state?.blocked ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-center gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-sm text-muted-foreground"
        >
          <Ban className="size-4 shrink-0" aria-hidden="true" />
          <p>Conversation blocked. You can’t send messages to {name}.</p>
        </div>
      ) : (
        <MessageComposer onSend={(text) => send(id, text)} />
      )}
    </section>
  );
}
