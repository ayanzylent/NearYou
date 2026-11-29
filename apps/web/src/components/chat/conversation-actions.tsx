"use client";

import { Ban, Eraser, Unlink } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { type Conversation, requestError } from "./chat-api";
import { ReportDialog } from "./report-dialog";

const actions = {
  clear: {
    label: "Clear my chat",
    title: "Clear your chat history?",
    description: "This clears the messages you can see. You can keep chatting.",
    icon: Eraser,
  },
  disconnect: {
    label: "Disconnect",
    title: "End this connection?",
    description: "The chat will become read-only. A new request must be accepted to chat again.",
    icon: Unlink,
  },
  block: {
    label: "Block",
    title: "Block this member?",
    description: "This ends the connection and prevents future chat requests between you.",
    icon: Ban,
  },
} as const;

type Action = keyof typeof actions;

export function ConfirmAction({
  action,
  disabled,
  onConfirm,
}: {
  action: Action;
  disabled?: boolean;
  onConfirm: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const confirmation = useRef<(() => Promise<void>) | undefined>(undefined);
  const { label, title, description, icon: Icon } = actions[action];

  async function confirm() {
    if (!confirmation.current || pending) return;
    setPending(true);
    setError("");
    try {
      await confirmation.current();
      setOpen(false);
    } catch (problem) {
      setError(requestError(problem, "Couldn’t complete this action. Please try again."));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (pending) return;
        confirmation.current = value ? onConfirm : undefined;
        setOpen(value);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title={label}
          aria-label={label}
          disabled={disabled}
          className="text-muted-foreground"
        >
          <Icon className="size-4" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={() => void confirm()}
          >
            {pending ? "Saving…" : label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ConversationActions({
  conversation,
  clearedThrough,
  lastVisible,
  clear,
  disconnect,
  block,
}: {
  conversation: Conversation;
  clearedThrough: number;
  lastVisible: number;
  clear: (throughSeq: number) => Promise<void>;
  disconnect: (connectionVersion: number) => Promise<void>;
  block: () => Promise<void>;
}) {
  const { connectionVersion } = conversation;
  const clearThroughSeq = Math.max(conversation.lastSeq, lastVisible);
  return (
    <div className="flex flex-wrap items-center">
      <ConfirmAction
        action="clear"
        onConfirm={() => clear(clearThroughSeq)}
        disabled={clearThroughSeq <= clearedThrough}
      />
      {conversation.state === "active" && (
        <ConfirmAction action="disconnect" onConfirm={() => disconnect(connectionVersion)} />
      )}
      {conversation.state !== "blocked" && <ConfirmAction action="block" onConfirm={block} />}
      <ReportDialog targetUserId={conversation.peer.id} conversationId={conversation.id} />
    </div>
  );
}
