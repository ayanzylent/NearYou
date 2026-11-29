"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, jsonMutation } from "@/lib/member-api";
import {
  type Conversation,
  chatApi,
  type Message,
  type MessagePage,
  requestError,
  type SentMessage,
} from "./chat-api";
import { useMemberSession } from "./member-session";

type Thread = {
  conversation: Conversation;
  messages: Message[];
  hasOlder: boolean;
  syncedThrough: number;
  clearedThrough: number;
};

function mergeMessages(existing: Message[], incoming: Message[], clearedThrough: number) {
  const items = new Map<number, Message>();
  for (const item of [...existing, ...incoming]) {
    if (item.seq > clearedThrough) items.set(item.seq, item);
  }
  return Array.from(items.values()).sort((first, second) => first.seq - second.seq);
}

export function useConversation(id: string) {
  const path = `conversations/${encodeURIComponent(id)}`;
  const { revision, refresh } = useMemberSession();
  const [thread, setThread] = useState<Thread>();
  const [error, setError] = useState("");
  const [olderPending, setOlderPending] = useState(false);
  const [olderError, setOlderError] = useState("");
  const current = useRef<Thread | undefined>(undefined);
  const markAttempt = useRef(0);

  const update = useCallback((apply: (previous: Thread | undefined) => Thread | undefined) => {
    current.current = apply(current.current);
    setThread(current.current);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Update signals trigger catch-up reads.
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };

    async function synchronize() {
      try {
        const previous = current.current;
        const [conversation, first] = await Promise.all([
          chatApi<Conversation>(path, options),
          previous ? undefined : chatApi<MessagePage>(`${path}/messages`, options),
        ]);
        if (controller.signal.aborted) return;

        let clearedThrough = Math.max(
          previous?.clearedThrough ?? 0,
          conversation.clearedThroughSeq,
          first?.clearedThroughSeq ?? 0,
        );
        let syncedThrough = Math.max(
          clearedThrough,
          previous?.syncedThrough ?? 0,
          ...(first?.items ?? []).map(({ seq }) => seq),
        );
        const incoming = first?.items ?? [];
        if (syncedThrough < conversation.lastSeq) {
          let hasMore = true;
          while (hasMore && !controller.signal.aborted) {
            const page = await chatApi<MessagePage>(
              `${path}/messages?afterSeq=${syncedThrough}`,
              options,
            );
            incoming.push(...page.items);
            clearedThrough = Math.max(clearedThrough, page.clearedThroughSeq);
            const next = Math.max(
              syncedThrough,
              clearedThrough,
              ...page.items.map(({ seq }) => seq),
            );
            hasMore = page.hasMore && next > syncedThrough;
            syncedThrough = next;
          }
        }
        if (controller.signal.aborted) return;
        update((latest) => {
          const cutoff = Math.max(latest?.clearedThrough ?? 0, clearedThrough);
          const messages = mergeMessages(latest?.messages ?? [], incoming, cutoff);
          return {
            conversation,
            messages,
            clearedThrough: cutoff,
            syncedThrough: Math.max(syncedThrough, latest?.syncedThrough ?? 0, cutoff),
            hasOlder: Boolean(
              (first?.hasMore ?? latest?.hasOlder) && (messages[0]?.seq ?? 0) > cutoff + 1,
            ),
          };
        });
        setError("");
      } catch (problem) {
        if (controller.signal.aborted) return;
        if (problem instanceof ApiError && [403, 404, 410].includes(problem.status)) {
          update(() => undefined);
          setError("This conversation is unavailable.");
        } else {
          setError("Couldn’t load this conversation. Please try again.");
        }
      }
    }

    void synchronize();
    return () => controller.abort();
  }, [path, revision, update]);

  async function loadOlder() {
    const beforeSeq = current.current?.messages[0]?.seq;
    if (!beforeSeq || olderPending) return;
    setOlderPending(true);
    setOlderError("");
    try {
      const page = await chatApi<MessagePage>(`${path}/messages?beforeSeq=${beforeSeq}`);
      update((latest) => {
        if (!latest) return latest;
        const clearedThrough = Math.max(latest.clearedThrough, page.clearedThroughSeq);
        const messages = mergeMessages(latest.messages, page.items, clearedThrough);
        return {
          ...latest,
          messages,
          clearedThrough,
          hasOlder: page.hasMore && (messages[0]?.seq ?? 0) > clearedThrough + 1,
        };
      });
    } catch (problem) {
      setOlderError(requestError(problem, "Couldn’t load earlier messages."));
    } finally {
      setOlderPending(false);
    }
  }

  const markRead = useCallback(
    async (throughSeq: number) => {
      if (throughSeq <= markAttempt.current || document.visibilityState !== "visible") return;
      markAttempt.current = throughSeq;
      try {
        await chatApi(`${path}/read`, jsonMutation("PUT", { throughSeq }));
        refresh();
      } catch {
        if (markAttempt.current === throughSeq) markAttempt.current = 0;
      }
    },
    [path, refresh],
  );

  async function send(text: string, clientMessageId: string, connectionVersion: number) {
    const active = current.current?.conversation;
    if (!active?.canSend) throw new Error("Conversation is closed");
    try {
      const result = await chatApi<SentMessage>(
        `${path}/messages`,
        jsonMutation("POST", {
          clientMessageId,
          connectionVersion,
          text,
        }),
      );
      update(
        (latest) =>
          latest && {
            ...latest,
            messages: mergeMessages(
              latest.messages,
              [{ ...result, mine: true, text }],
              latest.clearedThrough,
            ),
          },
      );
    } finally {
      refresh();
    }
  }

  async function clear(throughSeq: number) {
    const result = await chatApi<{ clearedThroughSeq: number }>(
      `${path}/clear`,
      jsonMutation("PUT", { throughSeq }),
    );
    update((previous) => {
      if (!previous) return previous;
      const clearedThrough = Math.max(previous.clearedThrough, result.clearedThroughSeq);
      return {
        ...previous,
        clearedThrough,
        hasOlder: false,
        messages: previous.messages.filter(({ seq }) => seq > clearedThrough),
      };
    });
    refresh();
  }

  async function disconnect(connectionVersion: number) {
    try {
      await chatApi(`${path}/disconnect`, jsonMutation("POST", { connectionVersion }));
      update((previous) =>
        previous?.conversation.connectionVersion === connectionVersion
          ? {
              ...previous,
              conversation: { ...previous.conversation, state: "disconnected", canSend: false },
            }
          : previous,
      );
    } finally {
      refresh();
    }
  }

  async function block() {
    const peer = current.current?.conversation.peer;
    if (!peer) return;
    await chatApi(`blocks/${encodeURIComponent(peer.id)}`, { method: "PUT" });
    refresh();
  }

  return {
    thread,
    error,
    olderError,
    olderPending,
    loadOlder,
    markRead,
    send,
    clear,
    disconnect,
    block,
    refresh,
  };
}
