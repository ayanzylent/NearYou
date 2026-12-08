"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Candidate } from "./chat-api";
import { DiscoverCard } from "./discover-card";
import { useMemberSession } from "./member-session";
import { useChatPages } from "./use-chat-pages";

export function DiscoverView() {
  const page = useChatPages<Candidate>("discover");
  const { refresh } = useMemberSession();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const unseen = page.items.filter((candidate) => !dismissedIds.includes(candidate.id));
  const current = unseen[0];
  const next = unseen[1];

  useEffect(() => {
    if (page.loaded && page.hasMore && !page.pending && unseen.length <= 3) {
      page.loadMore();
    }
  }, [page, unseen.length]);

  function dismiss(id: string) {
    setDismissedIds((previous) => (previous.includes(id) ? previous : [...previous, id]));
  }

  function resetDeck() {
    setDismissedIds([]);
    page.retry();
  }

  return (
    <section
      aria-labelledby="discover-title"
      className="flex min-h-0 flex-col items-center justify-center overflow-hidden p-3 sm:p-5 lg:p-6"
    >
      <h1 id="discover-title" className="sr-only">
        Discover
      </h1>

      {!page.loaded && page.pending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading members…
        </p>
      )}

      {page.error && !current && (
        <div className="grid justify-items-center gap-3 text-center">
          <p role="alert" className="text-sm">
            Couldn’t load members.
          </p>
          <Button variant="outline" onClick={page.retry} disabled={page.pending}>
            Try again
          </Button>
        </div>
      )}

      {page.loaded && !page.error && !current && (
        <div className="w-full max-w-[350px] rounded-3xl border bg-card p-8 text-center">
          <p className="text-base font-semibold">No more profiles right now</p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Check back later for new people nearby.
          </p>
          {dismissedIds.length > 0 && (
            <Button onClick={resetDeck} disabled={page.pending} className="mt-5 rounded-full">
              Start over
            </Button>
          )}
        </div>
      )}

      {current && (
        <DiscoverCard
          key={current.id}
          candidate={current}
          nextCandidate={next}
          onSwipe={() => dismiss(current.id)}
          onExpiredPhoto={refresh}
        />
      )}
    </section>
  );
}
