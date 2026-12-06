"use client";

import { displayTimeZone } from "@dating/constants";
import { Check, Clock, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ActiveSnapshot, OnboardingSnapshot } from "./onboarding-api";

export type StatusSnapshot =
  | Extract<OnboardingSnapshot, { nextStep: "restricted" }>
  | (ActiveSnapshot & { nextStep: "under-review" });

const submittedAtFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: displayTimeZone,
});

function formatSubmittedAt(submittedAt?: string) {
  if (!submittedAt) return undefined;
  const parsed = Date.parse(submittedAt);
  if (Number.isNaN(parsed)) return undefined;
  return submittedAtFormat.format(new Date(parsed));
}

function StatusFooter({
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

export function OnboardingStatusView({
  snapshot,
  checking,
  error,
  lastCheckedAt,
  onCheckStatus,
  onRefreshPhoto,
}: {
  snapshot: StatusSnapshot;
  checking: boolean;
  error: boolean;
  lastCheckedAt?: string;
  onCheckStatus: () => void;
  onRefreshPhoto: () => void;
}) {
  const retriedUrl = useRef<string | undefined>(undefined);

  if (snapshot.nextStep === "restricted") {
    return (
      <section aria-labelledby="restricted-status-title" className="flex flex-1 flex-col pt-6">
        <div className="my-auto space-y-4 rounded-2xl border border-border bg-card p-6 text-center">
          <span
            aria-hidden="true"
            className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive"
          >
            <Lock className="size-5" />
          </span>
          <div className="space-y-2">
            <Badge variant="destructive">Account restricted</Badge>
            <h1
              id="restricted-status-title"
              className="text-[1.625rem] leading-[1.2] font-semibold tracking-[-0.04em]"
            >
              Your account is restricted
            </h1>
            <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
              Member features are unavailable while your account is restricted. Check back later or
              sign out.
            </p>
          </div>
        </div>
        <StatusFooter
          checking={checking}
          error={error}
          lastCheckedAt={lastCheckedAt}
          pendingLabel="still restricted"
          onCheckStatus={onCheckStatus}
        />
      </section>
    );
  }

  const submittedAt = snapshot.review?.submittedAt;
  const submittedLabel = formatSubmittedAt(submittedAt);
  const photoCount = (snapshot.profilePicture ? 1 : 0) + snapshot.media.length;
  const initial = snapshot.details.name.trim()[0]?.toUpperCase() || "D";
  const avatarPhoto = snapshot.profilePicture;

  return (
    <section
      aria-labelledby="review-status-title"
      className="flex flex-1 flex-col justify-between pt-6"
    >
      <div className="my-auto space-y-5 text-center">
        <div className="relative mx-auto grid size-24 place-items-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-[color-mix(in_oklch,var(--primary)_18%,var(--border))]"
          />
          <span
            aria-hidden="true"
            className="absolute inset-2 rounded-full border border-dashed border-[color-mix(in_oklch,var(--primary)_22%,transparent)]"
          />
          <span className="relative grid size-16 place-items-center overflow-hidden rounded-full border-2 border-primary bg-primary/10 text-lg font-semibold text-primary">
            <span aria-hidden="true">{initial}</span>
            {avatarPhoto && (
              <Image
                key={avatarPhoto.url}
                src={avatarPhoto.url}
                alt=""
                width={64}
                height={64}
                unoptimized
                referrerPolicy="no-referrer"
                className="absolute inset-0 size-full object-cover object-[center_30%]"
                onError={(event) => {
                  event.currentTarget.hidden = true;
                  const expired = Date.parse(avatarPhoto.expiresAt) <= Date.now();
                  if (expired && retriedUrl.current !== avatarPhoto.url) {
                    retriedUrl.current = avatarPhoto.url;
                    onRefreshPhoto();
                  }
                }}
              />
            )}
          </span>
          <span
            aria-hidden="true"
            className="absolute right-1 bottom-1 grid size-6 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground"
          >
            <Check className="size-3.5" strokeWidth={2.5} />
          </span>
        </div>

        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            {submittedAt && submittedLabel ? (
              <>
                <span>Submitted</span>
                <time dateTime={submittedAt}>{submittedLabel}</time>
              </>
            ) : (
              <span>Profile submitted</span>
            )}
          </div>
          <h1
            id="review-status-title"
            className="text-[1.75rem] leading-[1.2] font-semibold tracking-[-0.055em] text-balance min-[1024px]:text-[2rem]"
          >
            We’re checking your profile
          </h1>
          <p className="mx-auto max-w-[34ch] text-sm leading-relaxed text-pretty text-muted-foreground">
            Discover and Chats unlock as soon as our team confirms your verification selfie.
          </p>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-border bg-muted/50 p-4 text-left">
          <div className="flex items-center gap-2.5 text-sm">
            <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              {photoCount > 0
                ? `Selfie & ${photoCount} profile ${photoCount === 1 ? "photo" : "photos"} queued`
                : "Profile & verification selfie queued"}
            </span>
          </div>
          <div className="flex items-center gap-2.5 text-sm">
            <Clock className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>Feel free to close this tab and check back later</span>
          </div>
        </div>
      </div>

      <StatusFooter
        checking={checking}
        error={error}
        lastCheckedAt={lastCheckedAt}
        pendingLabel="still under review"
        onCheckStatus={onCheckStatus}
      />
    </section>
  );
}
