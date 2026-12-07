"use client";

import { displayTimeZone } from "@nearyou/constants";
import { Check, Clock, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SessionErrorState, SessionLoadingState } from "@/components/auth/session-guard-state";
import { accountHomePath, onboardingSnapshotRoute } from "@/lib/account-routes";
import { authClient } from "@/lib/auth-client";
import { ApiError } from "@/lib/member-api";
import { loadOnboarding, type UnderReviewSnapshot } from "./onboarding-api";
import { formatCheckedTime, StatusFooter } from "./status-footer";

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

export function PendingReviewView() {
  const router = useRouter();
  const { data: session, isPending, error: sessionError, refetch } = authClient.useSession();
  const [snapshot, setSnapshot] = useState<UnderReviewSnapshot>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string>();
  const retriedUrl = useRef<string | undefined>(undefined);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt explicitly retries review load.
  useEffect(() => {
    if (isPending) return;
    if (!session) {
      if (!sessionError || sessionError.status === 401) router.replace("/");
      return;
    }
    const home = accountHomePath(session.user.role, session.user.status);
    if (home !== "/review") {
      router.replace(home);
      return;
    }

    let active = true;
    setLoadError(false);
    void loadOnboarding()
      .then((next) => {
        if (!active) return;
        if (next.nextStep !== "under-review") {
          void refetch().finally(() => {
            if (active) router.replace(onboardingSnapshotRoute(next));
          });
          return;
        }
        setSnapshot({ ...next, nextStep: next.nextStep });
      })
      .catch((problem: unknown) => {
        if (!active) return;
        if (problem instanceof ApiError && problem.status === 401) {
          router.replace("/");
          return;
        }
        if (problem instanceof ApiError && problem.status === 403) {
          void authClient.getSession().then(({ data }) => {
            if (!active) return;
            if (!data?.user) {
              router.replace("/");
              return;
            }
            void refetch().finally(() => {
              if (active) router.replace(accountHomePath(data.user.role, data.user.status));
            });
          });
          return;
        }
        setLoadError(true);
      });

    return () => {
      active = false;
    };
  }, [attempt, isPending, refetch, router, session, sessionError]);

  async function applyUpdatedSnapshot(next: Awaited<ReturnType<typeof loadOnboarding>>) {
    if (next.nextStep !== "under-review") {
      await refetch().catch(() => undefined);
      router.replace(onboardingSnapshotRoute(next));
      return false;
    }
    setSnapshot({ ...next, nextStep: next.nextStep });
    return true;
  }

  async function checkStatus() {
    setChecking(true);
    setCheckError(false);
    try {
      const next = await loadOnboarding();
      if (await applyUpdatedSnapshot(next)) {
        setLastCheckedAt(formatCheckedTime());
      }
    } catch (problem) {
      if (problem instanceof ApiError && (problem.status === 401 || problem.status === 403)) {
        await refetch().catch(() => undefined);
        router.replace("/");
        return;
      }
      setCheckError(true);
    } finally {
      setChecking(false);
    }
  }

  async function refreshPhoto() {
    try {
      await applyUpdatedSnapshot(await loadOnboarding());
    } catch {
      // Keep the fallback monogram if silent presigned-URL refresh fails.
    }
  }

  if (isPending) return <SessionLoadingState />;
  if (!session && sessionError && sessionError.status !== 401) {
    return <SessionErrorState onRetry={() => void refetch()} />;
  }
  if (loadError) {
    return (
      <SessionErrorState
        message="Couldn’t load your review status."
        onRetry={() => setAttempt((count) => count + 1)}
      />
    );
  }
  if (!snapshot) return <SessionLoadingState />;

  const submittedAt = snapshot.review?.submittedAt;
  const submittedLabel = formatSubmittedAt(submittedAt);
  const photoCount = (snapshot.profilePicture ? 1 : 0) + snapshot.media.length;
  const initial = snapshot.details.name.trim()[0]?.toUpperCase() || "?";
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
                    void refreshPhoto();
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
        error={checkError}
        lastCheckedAt={lastCheckedAt}
        pendingLabel="still under review"
        onCheckStatus={() => void checkStatus()}
      />
    </section>
  );
}
