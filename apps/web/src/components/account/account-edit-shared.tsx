"use client";

import { profileConstants } from "@nearyou/constants";
import { maxImageMiB } from "@/components/onboarding/onboarding-image";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/member-api";

export type SaveProblem = { message: string; reload?: boolean };

const staleAccount: SaveProblem = {
  message: "Your saved account details changed. Reload to continue.",
  reload: true,
};

export function describeAccountProblem(problem: unknown): SaveProblem {
  if (problem instanceof ApiError) {
    switch (problem.code) {
      case "STALE_REVISION":
      case "PROFILE_INCOMPLETE":
      case "INVALID_MEDIA":
        return staleAccount;
      case "INVALID_NAME":
        return { message: "Enter your name." };
      case "INVALID_BIRTH_DATE":
      case "ADULT_REQUIRED":
        return {
          message: `Enter a valid date of birth. You must be at least ${profileConstants.minAge} to join.`,
        };
      case "INVALID_AGE_RANGE":
        return { message: "Maximum age must be at least the minimum age." };
      case "IMAGE_TOO_LARGE":
      case "REQUEST_TOO_LARGE":
        return { message: `Choose an image no larger than ${maxImageMiB} MiB.` };
      case "UNSUPPORTED_IMAGE":
      case "INVALID_IMAGE":
        return { message: "Choose a valid JPEG, PNG, or WebP image." };
      case "UPLOAD_NOT_RECEIVED":
      case "UPLOAD_FAILED":
      case "MEDIA_UNAVAILABLE":
        return { message: "Couldn’t upload the photo. Try again." };
      case "UPLOAD_EXPIRED":
        return { message: "The photo upload expired. Try again." };
      case "UPLOAD_LIMIT_REACHED":
        return { message: "Too many pending photo uploads. Wait a moment and try again." };
      case "UPLOADS_DISABLED":
        return { message: "Photo uploads are temporarily unavailable. Try again later." };
    }
    if (problem.status === 429) {
      return { message: "Too many requests. Wait a moment and try again." };
    }
  }
  return { message: "Couldn’t save your changes. Try again." };
}

export function ProblemAlert({
  problem,
  onReload,
}: {
  problem?: SaveProblem;
  onReload: () => void;
}) {
  if (!problem) return null;
  return (
    <div className="grid justify-items-start gap-2">
      <p className="text-sm text-destructive" role="alert">
        {problem.message}
      </p>
      {problem.reload && (
        <Button type="button" variant="outline" size="sm" onClick={onReload}>
          Reload account
        </Button>
      )}
    </div>
  );
}

export function EditSaveBar({
  submitLabel,
  savingLabel,
  saving,
  disabled,
  problem,
  statusMessage,
  onReload,
}: {
  submitLabel: string;
  savingLabel: string;
  saving: boolean;
  disabled: boolean;
  problem?: SaveProblem;
  statusMessage?: string;
  onReload: () => void;
}) {
  return (
    <div className="sticky bottom-0 z-10 border-t border-border bg-background/95 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] backdrop-blur-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <ProblemAlert problem={problem} onReload={onReload} />
          <p role="status" className={statusMessage ? "text-sm text-muted-foreground" : "sr-only"}>
            {statusMessage ?? ""}
          </p>
        </div>
        <Button type="submit" disabled={disabled} className="min-h-11 shrink-0 sm:min-w-36">
          {saving ? savingLabel : submitLabel}
        </Button>
      </div>
    </div>
  );
}
