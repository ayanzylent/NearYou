"use client";

import { Button } from "@/components/ui/button";

export function SessionLoadingState({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <p
      role="status"
      className={
        fullScreen
          ? "grid min-h-dvh place-items-center text-muted-foreground"
          : "grid flex-1 place-items-center py-10 text-muted-foreground"
      }
    >
      Loading…
    </p>
  );
}

export function SessionErrorState({
  message = "We couldn’t verify your session.",
  onRetry,
  fullScreen = false,
}: {
  message?: string;
  onRetry: () => void;
  fullScreen?: boolean;
}) {
  return (
    <div
      className={
        fullScreen
          ? "grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center"
          : "grid flex-1 place-content-center justify-items-center gap-4 py-10 text-center"
      }
    >
      <p role="alert">{message}</p>
      <Button type="button" variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
