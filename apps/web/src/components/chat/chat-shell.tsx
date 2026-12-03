"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { type Conversation, chatTime } from "./chat-api";
import { ChatAvatar } from "./chat-avatar";
import { useChatPages } from "./use-chat-pages";

function Inbox({ active }: { active: string | null }) {
  const page = useChatPages<Conversation>("chat/conversations");
  const Heading = active ? "h2" : "h1";

  return (
    <section
      aria-labelledby="chat-inbox-heading"
      className={`min-h-0 min-w-0 overflow-y-auto bg-background lg:border-r ${active ? "hidden lg:block" : ""}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-6 sm:px-6 lg:pt-8">
        <Heading id="chat-inbox-heading" className="text-[2rem]/tight font-semibold tracking-tight">
          Chats
          <span className="text-primary" aria-hidden="true">
            .
          </span>
        </Heading>
        <Button asChild variant="outline" size="sm">
          <Link href="/chats/requests" aria-current={active === "requests" ? "page" : undefined}>
            Requests
          </Link>
        </Button>
      </header>
      {!page.loaded && page.pending && (
        <p role="status" className="px-5 text-muted-foreground">
          Loading chats…
        </p>
      )}
      {page.error && (
        <div className="grid justify-items-start gap-2 px-5 pb-4">
          <p role="alert">Couldn’t load chats.</p>
          <Button variant="outline" onClick={page.retry} disabled={page.pending}>
            Try again
          </Button>
        </div>
      )}
      {page.loaded && !page.items.length && (
        <div className="grid justify-items-start gap-3 px-5 text-muted-foreground sm:px-6">
          <p>Accepted chat requests appear here.</p>
          <Button asChild variant="outline">
            <Link href="/discover">Discover members</Link>
          </Button>
        </div>
      )}
      <ul aria-label="Conversations" className="space-y-1 px-2 pb-4 sm:px-3">
        {page.items.map(({ id, peer, preview, state, unread }) => {
          const selected = active === id;
          return (
            <li key={id}>
              <Link
                href={`/chats/${id}`}
                aria-current={selected ? "page" : undefined}
                className={`flex min-h-20 items-center gap-3 rounded-2xl px-3 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${selected ? "bg-primary/10 hover:bg-primary/15" : "hover:bg-muted"}`}
              >
                <ChatAvatar peer={peer} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <span className="text-base font-semibold">{peer.name}</span>
                    {preview && (
                      <time dateTime={preview.createdAt} className="text-xs text-muted-foreground">
                        {chatTime(preview.createdAt)}
                      </time>
                    )}
                  </span>
                  <span className="mt-0.5 flex min-w-0 items-center gap-2">
                    <span
                      className={`min-w-0 flex-1 truncate text-sm ${unread ? "font-medium text-foreground" : "text-muted-foreground"}`}
                    >
                      {preview?.text ??
                        (state === "active" ? "Start a conversation" : "Conversation ended")}
                    </span>
                    {unread && (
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
      {page.hasMore && (
        <Button
          variant="outline"
          className="mx-5 mb-5"
          onClick={page.loadMore}
          disabled={page.pending}
        >
          Load more
        </Button>
      )}
    </section>
  );
}

export function ChatShell({ children }: { children: ReactNode }) {
  const active = useSelectedLayoutSegment();
  return (
    <div className="grid min-h-0 min-w-0 grid-cols-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[clamp(18rem,27vw,23rem)_minmax(0,1fr)]">
      <Inbox active={active} />
      {children}
    </div>
  );
}
