"use client";

import { useEffect, useState } from "react";
import { approvedMemberApi, type Page } from "./chat-api";
import { useMemberSession } from "./member-session";

export function useChatPages<T>(path: string) {
  const { revision } = useMemberSession();
  const [page, setPage] = useState<Page<T>>();
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(true);
  const [pageCount, setPageCount] = useState(1);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry and update signals reload the page.
  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const items: T[] = [];
        let nextCursor: string | null | undefined;
        for (let index = 0; index < pageCount; index++) {
          const separator = path.includes("?") ? "&" : "?";
          const url = nextCursor
            ? `${path}${separator}cursor=${encodeURIComponent(nextCursor)}`
            : path;
          const next = await approvedMemberApi<Page<T>>(url, { signal: controller.signal });
          items.push(...next.items);
          nextCursor = next.nextCursor;
          if (!nextCursor) break;
        }
        if (!controller.signal.aborted) {
          setPage({ items, nextCursor });
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setPending(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt, pageCount, path, revision]);

  return {
    items: page?.items ?? [],
    loaded: Boolean(page),
    pending,
    error,
    hasMore: Boolean(page?.nextCursor),
    loadMore() {
      setPending(true);
      setPageCount((previous) => previous + 1);
    },
    retry() {
      setPending(true);
      setAttempt((previous) => previous + 1);
    },
  };
}
