"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  chatApi,
  chatDate,
  type Invitation,
  type InvitationResult,
  requestError,
} from "./chat-api";
import { ChatAvatar } from "./chat-avatar";
import { ConfirmAction } from "./conversation-actions";
import { useMemberSession } from "./member-session";
import { ReportDialog } from "./report-dialog";
import { useChatPages } from "./use-chat-pages";

export type Direction = "incoming" | "outgoing";
type Decision = "accept" | "decline" | "cancel";

export function RequestsView({ direction }: { direction: Direction }) {
  const page = useChatPages<Invitation>(`chat/invitations?direction=${direction}`);
  const { refresh } = useMemberSession();
  const router = useRouter();
  const [pending, setPending] = useState<string>();
  const [handled, setHandled] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const invitations = page.items.filter(({ id }) => !handled.includes(id));

  async function decide(invitation: Invitation, decision: Decision) {
    setPending(invitation.id);
    setError("");
    setNotice("");
    try {
      const result = await chatApi<InvitationResult>(`invitations/${invitation.id}/${decision}`, {
        method: "POST",
      });
      setHandled((previous) => [...previous, invitation.id]);
      refresh();
      if (decision === "accept" && result.conversationId) {
        router.push(`/chats/${result.conversationId}`);
      } else {
        setNotice(decision === "cancel" ? "Request cancelled." : "Request declined.");
      }
    } catch (problem) {
      setError(requestError(problem, "Couldn’t update the request. Please try again."));
      refresh();
    } finally {
      setPending(undefined);
    }
  }

  async function block(invitation: Invitation) {
    await chatApi(`blocks/${encodeURIComponent(invitation.peer.id)}`, { method: "PUT" });
    setHandled((previous) => [...previous, invitation.id]);
    setNotice("Member blocked.");
    refresh();
  }

  return (
    <section
      aria-labelledby="requests-title"
      className="min-h-0 overflow-y-auto px-5 py-6 sm:px-6 lg:p-8"
    >
      <div className="mx-auto max-w-2xl">
        <header className="mb-5 flex items-center gap-2">
          <Button asChild size="icon" variant="ghost" className="lg:hidden">
            <Link href="/chats" aria-label="Back to chats">
              <ArrowLeft className="size-5" />
            </Link>
          </Button>
          <h1 id="requests-title" className="text-[2rem]/tight font-semibold tracking-tight">
            Chat requests
          </h1>
        </header>
        <nav aria-label="Chat request folders" className="mb-5 flex gap-2">
          <Button asChild variant={direction === "incoming" ? "default" : "outline"}>
            <Link
              href="/chats/requests"
              aria-current={direction === "incoming" ? "page" : undefined}
            >
              Incoming
            </Link>
          </Button>
          <Button asChild variant={direction === "outgoing" ? "default" : "outline"}>
            <Link
              href="/chats/requests?direction=outgoing"
              aria-current={direction === "outgoing" ? "page" : undefined}
            >
              Sent
            </Link>
          </Button>
        </nav>
        {!page.loaded && page.pending && (
          <p role="status" className="text-muted-foreground">
            Loading requests…
          </p>
        )}
        {page.error && (
          <div className="mb-4 grid justify-items-start gap-2">
            <p role="alert">Couldn’t load requests.</p>
            <Button variant="outline" onClick={page.retry} disabled={page.pending}>
              Try again
            </Button>
          </div>
        )}
        {notice && (
          <p role="status" className="mb-3 text-sm text-muted-foreground">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {page.loaded && !invitations.length && (
          <p className="text-muted-foreground">
            {direction === "incoming"
              ? "You have no incoming requests."
              : "You have no pending sent requests."}
          </p>
        )}
        <ul className="grid gap-3">
          {invitations.map((invitation) => (
            <li
              key={invitation.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border p-3"
            >
              <ChatAvatar peer={invitation.peer} />
              <div className="min-w-24 flex-1">
                <h2 className="font-semibold wrap-anywhere">{invitation.peer.name}</h2>
                <time dateTime={invitation.createdAt} className="text-sm text-muted-foreground">
                  {chatDate(invitation.createdAt)}
                </time>
              </div>
              {direction === "incoming" ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={Boolean(pending)}
                    onClick={() => void decide(invitation, "decline")}
                  >
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    disabled={Boolean(pending)}
                    onClick={() => void decide(invitation, "accept")}
                  >
                    Accept
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={Boolean(pending)}
                  onClick={() => void decide(invitation, "cancel")}
                >
                  Cancel request
                </Button>
              )}
              <div className="flex">
                <ConfirmAction
                  action="block"
                  disabled={Boolean(pending)}
                  onConfirm={() => block(invitation)}
                />
                <ReportDialog targetUserId={invitation.peer.id} />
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
