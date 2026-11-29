"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { jsonMutation } from "@/lib/member-api";
import {
  type Conversation,
  chatApi,
  chatDate,
  chatTime,
  type Message,
  requestError,
} from "./chat-api";
import { ChatAvatar } from "./chat-avatar";
import { ConversationActions } from "./conversation-actions";
import { MessageComposer } from "./message-composer";
import { ReportDialog } from "./report-dialog";
import { useConversation } from "./use-conversation";

function MessageBubble({
  message,
  peerId,
  peerName,
  conversationId,
}: {
  message: Message;
  peerId: string;
  peerName: string;
  conversationId: string;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${message.mine ? "items-end" : "items-start"}`}>
      <span className="sr-only">{message.mine ? "You" : peerName}:</span>
      <div className="flex min-w-0 max-w-[95%] items-start gap-1 sm:max-w-[80%]">
        <p
          className={`min-w-0 rounded-2xl px-3.5 py-2.5 text-base leading-relaxed wrap-anywhere whitespace-pre-wrap ${message.mine ? "rounded-br-md bg-primary/15" : "rounded-bl-md bg-muted"}`}
        >
          {message.text}
        </p>
        {!message.mine && (
          <ReportDialog
            targetUserId={peerId}
            conversationId={conversationId}
            messageId={message.id}
          />
        )}
      </div>
      <time dateTime={message.createdAt} className="px-1 text-xs text-muted-foreground">
        {chatTime(message.createdAt)}
      </time>
    </div>
  );
}

function Reconnect({ conversation, refresh }: { conversation: Conversation; refresh: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef<string | undefined>(undefined);

  async function invite() {
    if (pending) return;
    const clientRequestId = requestId.current ?? crypto.randomUUID();
    requestId.current = clientRequestId;
    setPending(true);
    setError("");
    try {
      await chatApi(
        "invitations",
        jsonMutation("POST", { recipientId: conversation.peer.id, clientRequestId }),
      );
      requestId.current = undefined;
    } catch (problem) {
      setError(requestError(problem, "Couldn’t send the request. Please try again."));
    } finally {
      setPending(false);
      refresh();
    }
  }

  return (
    <div className="grid justify-items-center gap-2">
      <p>This connection has ended.</p>
      {conversation.pendingRequest ? (
        <Button asChild size="sm" variant="outline">
          <Link
            href={
              conversation.pendingRequest === "incoming"
                ? "/chats/requests"
                : "/chats/requests?direction=outgoing"
            }
          >
            {conversation.pendingRequest === "incoming"
              ? "View incoming request"
              : "View sent request"}
          </Link>
        </Button>
      ) : (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void invite()}>
          {pending ? "Sending…" : "Send a new request"}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function ConversationView({ id }: { id: string }) {
  const conversation = useConversation(id);
  const {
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
  } = conversation;
  const router = useRouter();
  const scroll = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const anchor = useRef<{ top: number; height: number } | undefined>(undefined);
  const messages = thread?.messages;
  const lastVisible = messages?.at(-1)?.seq ?? 0;
  const unread = thread?.conversation.unread;

  useEffect(() => {
    if (!unread || !lastVisible) return;
    function readWhenVisible() {
      void markRead(lastVisible);
    }
    readWhenVisible();
    document.addEventListener("visibilitychange", readWhenVisible);
    return () => document.removeEventListener("visibilitychange", readWhenVisible);
  }, [lastVisible, markRead, unread]);

  useLayoutEffect(() => {
    const panel = scroll.current;
    if (!panel || !messages) return;
    if (anchor.current) {
      panel.scrollTop = anchor.current.top + panel.scrollHeight - anchor.current.height;
      anchor.current = undefined;
    } else if (followLatest.current) {
      panel.scrollTop = panel.scrollHeight;
    }
  }, [messages]);

  async function showEarlier() {
    const panel = scroll.current;
    if (panel) anchor.current = { top: panel.scrollTop, height: panel.scrollHeight };
    await loadOlder();
  }

  async function sendAndFollow(text: string, clientMessageId: string, connectionVersion: number) {
    followLatest.current = true;
    await send(text, clientMessageId, connectionVersion);
  }

  async function blockAndLeave() {
    await block();
    router.replace("/chats");
  }

  const back = (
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
  );

  if (!thread || !messages) {
    return (
      <section aria-labelledby="conversation-title" className="min-h-0 overflow-y-auto">
        <header className="flex items-center gap-2 border-b px-3 py-3 sm:px-5">
          {back}
          <h1 id="conversation-title" className="text-lg font-semibold">
            Conversation
          </h1>
        </header>
        <div className="grid justify-items-start gap-3 p-5">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <Button variant="outline" onClick={refresh}>
                Try again
              </Button>
            </>
          ) : (
            <p role="status" className="text-muted-foreground">
              Loading conversation…
            </p>
          )}
        </div>
      </section>
    );
  }

  const { peer, canSend, state, connectionVersion } = thread.conversation;
  return (
    <section
      aria-labelledby="conversation-title"
      className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto]"
    >
      <header className="flex flex-wrap items-center gap-2 border-b px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-5 lg:px-6">
        {back}
        <div className="flex min-w-[min(7rem,100%)] flex-1 items-center gap-2.5">
          <ChatAvatar peer={peer} size={40} />
          <h1
            id="conversation-title"
            className="min-w-0 text-lg leading-tight font-semibold wrap-anywhere"
          >
            {peer.name}
          </h1>
        </div>
        <ConversationActions
          conversation={thread.conversation}
          clearedThrough={thread.clearedThrough}
          lastVisible={lastVisible}
          clear={clear}
          disconnect={disconnect}
          block={blockAndLeave}
        />
      </header>
      <div
        ref={scroll}
        role="log"
        aria-label={`Messages with ${peer.name}`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll the chat history.
        tabIndex={0}
        onScroll={(event) => {
          const panel = event.currentTarget;
          followLatest.current = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 80;
        }}
        className="min-h-0 overflow-y-auto overscroll-contain scrollbar-thin focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <div className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6 lg:py-7">
          {error && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
              <Button variant="outline" size="sm" onClick={refresh}>
                Try again
              </Button>
            </div>
          )}
          {thread.hasOlder && (
            <div className="mb-4 text-center">
              <Button
                variant="outline"
                size="sm"
                disabled={olderPending}
                onClick={() => void showEarlier()}
              >
                {olderPending ? "Loading…" : "Load earlier messages"}
              </Button>
              {olderError && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {olderError}
                </p>
              )}
            </div>
          )}
          {!messages.length && (
            <p className="py-5 text-center text-sm text-muted-foreground">
              {canSend ? "Start the conversation with a hello." : "No messages to show."}
            </p>
          )}
          <ol className="space-y-3">
            {messages.map((message, index) => {
              const day = chatDate(message.createdAt);
              const previous = messages[index - 1];
              return (
                <li key={message.id}>
                  {(!previous || chatDate(previous.createdAt) !== day) && (
                    <p className="mb-3 text-center">
                      <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                        {day}
                      </span>
                    </p>
                  )}
                  <MessageBubble
                    message={message}
                    peerId={peer.id}
                    peerName={peer.name}
                    conversationId={id}
                  />
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      {canSend ? (
        <MessageComposer
          key={connectionVersion}
          connectionVersion={connectionVersion}
          onSend={sendAndFollow}
        />
      ) : (
        <div
          role="status"
          className="border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-sm text-muted-foreground"
        >
          {state === "disconnected" ? (
            <Reconnect conversation={thread.conversation} refresh={refresh} />
          ) : (
            "You can’t send messages in this conversation."
          )}
        </div>
      )}
    </section>
  );
}
