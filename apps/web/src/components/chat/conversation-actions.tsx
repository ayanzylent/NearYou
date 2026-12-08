"use client";

import { AlertTriangle, Ban, Eraser, Flag, MoreVertical, Unlink } from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type Conversation, requestError } from "./chat-api";
import { ReportDialog } from "./report-dialog";

const actions = {
  clear: {
    label: "Clear my chat",
    title: "Clear your chat history?",
    description:
      "All messages currently visible in this conversation will be removed from your view. You can keep chatting.",
    consequence: "This permanently clears visible chat history for your inbox.",
    confirmLabel: "Clear chat",
    icon: Eraser,
  },
  disconnect: {
    label: "Disconnect",
    title: "Disconnect from this member?",
    description:
      "The conversation immediately becomes read-only. One of you must send and accept a new invite to chat again.",
    consequence: "This ends your active connection.",
    confirmLabel: "Disconnect",
    icon: Unlink,
  },
  block: {
    label: "Block",
    title: "Block this member?",
    description:
      "This ends your connection and blocks both of you from sending messages or invites in the future.",
    consequence: "Blocked members cannot contact you again.",
    confirmLabel: "Block member",
    icon: Ban,
  },
} as const;

type Action = keyof typeof actions;

function DangerDialogBody({
  action,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  action: Action;
  pending: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { title, description, consequence, confirmLabel } = actions[action];
  return (
    <DialogContent>
      <div className="flex items-start gap-3">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive"
          aria-hidden="true"
        >
          <AlertTriangle className="size-5" />
        </span>
        <div className="space-y-1">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </div>
      </div>
      <p className="rounded-xl border border-destructive/25 bg-destructive/5 px-3.5 py-2.5 text-sm font-medium text-destructive">
        {consequence}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" variant="destructive" disabled={pending} onClick={onConfirm}>
          {pending ? "Saving…" : confirmLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function useActionRunner(onDone: () => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function run(task: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await task();
      onDone();
    } catch (problem) {
      setError(requestError(problem, "Couldn’t complete this action. Please try again."));
    } finally {
      setPending(false);
    }
  }

  return { pending, error, setError, run };
}

/** Confirmation dialog trigger reused by member moderation surfaces such as invite rows. */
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
  const confirmation = useRef<(() => Promise<void>) | undefined>(undefined);
  const { pending, error, setError, run } = useActionRunner(() => setOpen(false));
  const { label, icon: Icon } = actions[action];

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
      <DangerDialogBody
        action={action}
        pending={pending}
        error={error}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          if (confirmation.current) void run(confirmation.current);
        }}
      />
    </Dialog>
  );
}

/** Compact three-dot conversation menu separating safety reporting from destructive thread actions. */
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
  const [reportOpen, setReportOpen] = useState(false);
  const [dialog, setDialog] = useState<{
    action: Action;
    open: boolean;
    task: () => Promise<void>;
  } | null>(null);
  const { pending, error, setError, run } = useActionRunner(() =>
    setDialog((current) => (current ? { ...current, open: false } : null)),
  );

  function closeDialog() {
    if (pending) return;
    setDialog((current) => (current ? { ...current, open: false } : null));
    setError("");
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Conversation options"
            title="Conversation options"
            className="min-h-11 min-w-11 shrink-0 text-muted-foreground hover:text-foreground"
          >
            <MoreVertical className="size-5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => setReportOpen(true)}>
            <Flag aria-hidden="true" />
            <span>Report profile</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="py-1.5 text-xs font-medium text-destructive">
            Danger zone
          </DropdownMenuLabel>
          <DropdownMenuItem
            variant="destructive"
            disabled={clearThroughSeq <= clearedThrough}
            onSelect={() => {
              setError("");
              setDialog({ action: "clear", open: true, task: () => clear(clearThroughSeq) });
            }}
          >
            <Eraser aria-hidden="true" />
            <span>{actions.clear.label}</span>
          </DropdownMenuItem>
          {conversation.state === "active" && (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                setError("");
                setDialog({
                  action: "disconnect",
                  open: true,
                  task: () => disconnect(connectionVersion),
                });
              }}
            >
              <Unlink aria-hidden="true" />
              <span>{actions.disconnect.label}</span>
            </DropdownMenuItem>
          )}
          {conversation.state !== "blocked" && (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                setError("");
                setDialog({ action: "block", open: true, task: block });
              }}
            >
              <Ban aria-hidden="true" />
              <span>{actions.block.label}</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={Boolean(dialog?.open)}
        onOpenChange={(value) => {
          if (!value) closeDialog();
        }}
      >
        {dialog && (
          <DangerDialogBody
            action={dialog.action}
            pending={pending}
            error={error}
            onCancel={closeDialog}
            onConfirm={() => void run(dialog.task)}
          />
        )}
      </Dialog>

      <ReportDialog
        targetUserId={conversation.peer.id}
        conversationId={conversation.id}
        open={reportOpen}
        onOpenChange={setReportOpen}
      />
    </>
  );
}
