"use client";

import { chatReportsConstants } from "@nearyou/constants";
import { Flag } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { jsonMutation } from "@/lib/member-api";
import { approvedMemberApi, requestError } from "./chat-api";

export function ReportDialog({
  targetUserId,
  conversationId,
  messageId,
}: {
  targetUserId: string;
  conversationId?: string;
  messageId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const label = messageId ? "Report message" : "Report profile";

  async function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = reason.trim();
    if (!text || busy) return;
    setBusy(true);
    setError("");
    try {
      await approvedMemberApi(
        "reports",
        jsonMutation("POST", { targetUserId, conversationId, messageId, reason: text }),
      );
      setReason("");
      setSent(true);
    } catch (problem) {
      setError(requestError(problem, "Couldn’t submit your report. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (busy) return;
        setOpen(value);
        if (!value) {
          setError("");
          setSent(false);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          title={label}
          className="text-muted-foreground"
        >
          <Flag className="size-4" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{sent ? "Report submitted" : label}</DialogTitle>
        {sent ? (
          <>
            <DialogDescription>Our moderation team will review your report.</DialogDescription>
            <DialogFooter>
              <Button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setSent(false);
                }}
              >
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={(event) => void report(event)} className="grid gap-4">
            <DialogDescription>
              Tell us what happened. Your report is sent to the moderation team.
            </DialogDescription>
            <Textarea
              aria-label="Reason for reporting"
              placeholder="What happened?"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={chatReportsConstants.maxReasonLength}
              required
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!reason.trim() || busy}>
                {busy ? "Submitting…" : "Submit report"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
