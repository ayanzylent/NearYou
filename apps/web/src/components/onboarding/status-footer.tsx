"use client";

import { displayTimeZone } from "@nearyou/constants";
import { RefreshCw } from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const checkedTimeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: displayTimeZone,
});

export function formatCheckedTime(now = new Date()) {
  return checkedTimeFormat.format(now);
}

export function StatusFooter({
  checking,
  error,
  lastCheckedAt,
  pendingLabel,
  onCheckStatus,
}: {
  checking: boolean;
  error: boolean;
  lastCheckedAt?: string;
  pendingLabel: string;
  onCheckStatus: () => void;
}) {
  return (
    <footer className="space-y-2.5 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] text-center">
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          Couldn’t check your account status. Try again.
        </p>
      ) : (
        lastCheckedAt && (
          <p role="status" className="text-xs text-muted-foreground">
            Checked at {lastCheckedAt} — {pendingLabel}
          </p>
        )
      )}
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="min-h-11 w-full bg-card"
        disabled={checking}
        onClick={onCheckStatus}
      >
        <RefreshCw className={cn("size-4", checking && "animate-spin")} aria-hidden="true" />
        {checking ? "Checking status…" : "Check status"}
      </Button>
      <SignOutButton />
    </footer>
  );
}
