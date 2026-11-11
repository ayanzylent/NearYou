"use client";

import { Heart, MessageCircle, Sparkles, UserRound } from "lucide-react";
import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import { ChatAvatar } from "./chat-avatar";
import { conversations, getConversation } from "./chat-data";
import { useChatSession } from "./chat-session";

function MemberNavigation({ desktop }: { desktop?: boolean }) {
  return (
    <nav
      aria-label="Member navigation"
      className={
        desktop
          ? "hidden min-h-0 flex-col items-center gap-10 overflow-y-auto border-r px-2 py-6 lg:flex"
          : "grid grid-cols-3 border-t bg-background px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
      }
    >
      {desktop && (
        <span
          role="img"
          aria-label="Dating"
          className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground"
        >
          <Heart className="size-5" aria-hidden="true" />
        </span>
      )}
      <ul className="contents">
        <li className="min-w-0">
          <button
            type="button"
            disabled
            title="Introductions"
            className="flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-xs text-muted-foreground lg:size-11"
          >
            <Sparkles className="size-5 shrink-0" aria-hidden="true" />
            <span className="max-w-full wrap-anywhere lg:sr-only">Introductions</span>
          </button>
        </li>
        <li className="min-w-0">
          <Link
            href="/chats"
            aria-current="page"
            title="Chats"
            className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-xs font-semibold text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-ring lg:size-11 lg:bg-primary/10"
          >
            <MessageCircle className="size-5 shrink-0" aria-hidden="true" />
            <span className="lg:sr-only">Chats</span>
          </Link>
        </li>
        <li className="min-w-0">
          <button
            type="button"
            disabled
            title="Profile"
            className="flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-xs text-muted-foreground lg:size-11"
          >
            <UserRound className="size-5 shrink-0" aria-hidden="true" />
            <span className="lg:sr-only">Profile</span>
          </button>
        </li>
      </ul>
      {desktop && (
        <span
          aria-hidden="true"
          className="mt-auto grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
        >
          A
        </span>
      )}
    </nav>
  );
}

function Inbox({ active }: { active?: string }) {
  const { threads } = useChatSession();
  const unreadCount = conversations.filter(
    ({ id, unread }) => unread && !threads[id]?.seen && active !== id,
  ).length;
  const Heading = active ? "h2" : "h1";

  return (
    <section
      aria-labelledby="chat-inbox-heading"
      className={`grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] bg-background lg:border-r ${active ? "hidden lg:grid" : ""}`}
    >
      <div className="min-h-0 overflow-y-auto overscroll-contain scrollbar-thin">
        <header className="px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-6 sm:px-6 lg:pt-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Heading
              id="chat-inbox-heading"
              className="text-[2rem]/tight font-semibold tracking-tight"
            >
              Chats
              <span className="text-primary" aria-hidden="true">
                .
              </span>
            </Heading>
            <Badge
              className="h-auto bg-primary/10 px-2.5 py-1 text-xs leading-snug text-primary"
              aria-label={`${conversations.length} conversations`}
            >
              {conversations.length}
            </Badge>
          </div>
          <p className="mt-2 text-base leading-relaxed text-muted-foreground">
            A little hello goes a long way.
          </p>
        </header>
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pb-2 text-sm font-medium text-muted-foreground sm:px-6">
          <span>Messages</span>
          {unreadCount > 0 && <span className="text-primary">{unreadCount} new</span>}
        </div>
        <ul aria-label="Conversations" className="space-y-1 px-2 pb-4 sm:px-3">
          {conversations.map((conversation) => {
            const { id, messages, name, inboxTime, unread } = conversation;
            const state = threads[id];
            const sent = state?.sent?.at(-1);
            const lastGroup = messages.at(-1);
            const excerpt = state?.blocked
              ? "Conversation blocked"
              : sent
                ? `You: ${sent.text}`
                : `${lastGroup?.direction === "outgoing" ? "You: " : ""}${lastGroup?.lines.at(-1) ?? ""}`;
            const selected = active === id;
            const isUnread = unread && !state?.seen && !selected;

            return (
              <li key={id}>
                <Link
                  href={`/chats/${id}`}
                  aria-current={selected ? "page" : undefined}
                  className={`flex min-h-20 items-center gap-3 rounded-2xl px-3 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${selected ? "bg-primary/10 hover:bg-primary/15" : "hover:bg-muted"}`}
                >
                  <ChatAvatar conversation={conversation} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="text-base font-semibold">{name}</span>
                      <span className="text-xs text-muted-foreground">
                        {sent?.time ?? inboxTime ?? lastGroup?.time}
                      </span>
                    </span>
                    <span className="mt-0.5 flex min-w-0 items-center gap-2">
                      <span
                        className={`min-w-0 flex-1 truncate text-sm ${isUnread ? "font-medium text-foreground" : "text-muted-foreground"}`}
                      >
                        {excerpt}
                      </span>
                      {isUnread && (
                        <>
                          <span
                            className="size-2 shrink-0 rounded-full bg-primary"
                            aria-hidden="true"
                          />
                          <span className="sr-only">Unread</span>
                        </>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      {!active && <MemberNavigation />}
    </section>
  );
}

export function ChatShell({ children }: { children: ReactNode }) {
  const active = getConversation(useSelectedLayoutSegment())?.id;
  const { markRead } = useChatSession();

  useEffect(() => {
    if (active) markRead(active);
  }, [active, markRead]);

  return (
    <div className="fixed inset-x-0 top-0 grid h-dvh min-w-0 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-hidden bg-background lg:grid-cols-[4.75rem_minmax(0,1fr)]">
      <MemberNavigation desktop />
      <main className="mx-auto grid min-h-0 w-full min-w-0 max-w-md grid-cols-1 grid-rows-[minmax(0,1fr)] lg:max-w-none lg:grid-cols-[clamp(18rem,27vw,23rem)_minmax(0,1fr)]">
        <Inbox active={active} />
        {children}
      </main>
    </div>
  );
}
