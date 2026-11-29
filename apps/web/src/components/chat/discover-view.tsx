"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { jsonMutation } from "@/lib/member-api";
import { type Candidate, chatApi, requestError } from "./chat-api";
import { ChatAvatar } from "./chat-avatar";
import { useMemberSession } from "./member-session";
import { ReportDialog } from "./report-dialog";
import { useChatPages } from "./use-chat-pages";

export function DiscoverView() {
  const page = useChatPages<Candidate>("discover");
  const { refresh } = useMemberSession();
  const [sending, setSending] = useState<string>();
  const [error, setError] = useState("");
  const attempts = useRef(new Map<string, string>());

  async function invite(recipientId: string) {
    const clientRequestId = attempts.current.get(recipientId) ?? crypto.randomUUID();
    attempts.current.set(recipientId, clientRequestId);
    setSending(recipientId);
    setError("");
    try {
      await chatApi("invitations", jsonMutation("POST", { recipientId, clientRequestId }));
      attempts.current.delete(recipientId);
      refresh();
      page.retry();
    } catch (problem) {
      setError(requestError(problem, "Couldn’t send the chat request. Please try again."));
    } finally {
      setSending(undefined);
    }
  }

  return (
    <section aria-labelledby="discover-title" className="min-h-0 overflow-y-auto p-5 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 id="discover-title" className="text-[2rem]/tight font-semibold tracking-tight">
            Discover
            <span className="text-primary" aria-hidden="true">
              .
            </span>
          </h1>
          <Button asChild variant="outline">
            <Link href="/chats/requests">Requests</Link>
          </Button>
        </header>
        {error && (
          <p role="alert" className="mb-4 text-sm text-destructive">
            {error}
          </p>
        )}
        {!page.loaded && page.pending && (
          <p role="status" className="text-muted-foreground">
            Loading members…
          </p>
        )}
        {page.error && (
          <div className="mb-4 grid justify-items-start gap-2">
            <p role="alert">Couldn’t load members.</p>
            <Button variant="outline" onClick={page.retry} disabled={page.pending}>
              Try again
            </Button>
          </div>
        )}
        {page.loaded && !page.items.length && (
          <p className="text-muted-foreground">No members are available right now.</p>
        )}
        <ul className="grid gap-4 md:grid-cols-2">
          {page.items.map((candidate) => (
            <li key={candidate.id} className="flex flex-col gap-4 rounded-2xl border p-4">
              <div className="flex items-center gap-3">
                <ChatAvatar peer={candidate} />
                <h2 className="min-w-0 flex-1 text-lg font-semibold wrap-anywhere">
                  {candidate.name}, {candidate.age}
                </h2>
                <ReportDialog targetUserId={candidate.id} />
              </div>
              {candidate.bio && (
                <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                  {candidate.bio}
                </p>
              )}
              <div className="mt-auto">
                {candidate.relation === "active" && candidate.conversationId ? (
                  <Button asChild variant="outline">
                    <Link href={`/chats/${candidate.conversationId}`}>Open chat</Link>
                  </Button>
                ) : candidate.relation === "incoming" ? (
                  <Button asChild variant="outline">
                    <Link href="/chats/requests">View request</Link>
                  </Button>
                ) : candidate.relation === "outgoing" ? (
                  <Button asChild variant="outline">
                    <Link href="/chats/requests?direction=outgoing">Request sent</Link>
                  </Button>
                ) : (
                  <Button
                    onClick={() => void invite(candidate.id)}
                    disabled={Boolean(sending) || page.pending}
                  >
                    {sending === candidate.id ? "Sending…" : "Request to chat"}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {page.hasMore && (
          <Button
            variant="outline"
            className="mt-5"
            onClick={page.loadMore}
            disabled={page.pending}
          >
            Load more
          </Button>
        )}
      </div>
    </section>
  );
}
