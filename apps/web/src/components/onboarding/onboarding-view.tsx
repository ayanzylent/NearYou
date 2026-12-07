"use client";

import { profileConstants } from "@nearyou/constants";
import { ArrowRight, ChevronLeft } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/member-api";
import { cn } from "@/lib/utils";
import {
  type ActiveSnapshot,
  loadOnboarding,
  type OnboardingSnapshot,
  saveOnboardingDetails,
  saveOnboardingPhotos,
  submitOnboarding,
} from "./onboarding-api";
import { type ProfileStep, profileSteps } from "./onboarding-config";
import { savedPhoto, useOnboardingDraft, validateStep } from "./onboarding-draft";
import { DetailsFields, PreferenceFields, RequiredMark } from "./onboarding-fields";
import { maxImageMiB } from "./onboarding-image";
import { PhotoFields } from "./onboarding-media";
import { SelfieFields } from "./onboarding-selfie";
import {
  type CachedUploadState,
  type PendingUploadItem,
  type PhotoUploadPhase,
  runMediaUploadBatch,
} from "./onboarding-upload";

const descriptions: Record<ProfileStep, string> = {
  details: "Start with the basics so we can set up your profile.",
  preferences: "Tell us who you’d like to meet and what you’re looking for.",
  photo: "Choose a clear photo of yourself, then add a few more if you’d like.",
  verification: "Look straight at the camera in good lighting with one open hand beside your face.",
};

function initialStep(snapshot: ActiveSnapshot): ProfileStep {
  const { nextStep } = snapshot;
  return nextStep === "under-review" || nextStep === "approved" ? "details" : nextStep;
}

type SaveProblem = { message: string; reload?: boolean };

const staleDraft: SaveProblem = {
  message: "Your saved draft has changed. Reload to continue.",
  reload: true,
};

function describeProblem(problem: unknown): SaveProblem {
  if (problem instanceof ApiError) {
    switch (problem.code) {
      case "STALE_REVISION":
      case "PROFILE_LOCKED":
      case "PROFILE_INCOMPLETE":
      case "INVALID_MEDIA":
        return staleDraft;
      case "INVALID_BIRTH_DATE":
      case "ADULT_REQUIRED":
        return {
          message: `Enter a valid date of birth. You must be at least ${profileConstants.minAge} to join.`,
        };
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
  return { message: "Couldn’t save your progress. Try again." };
}

export function OnboardingView({
  initialSnapshot,
  onStatusChange,
  onRestricted,
}: {
  initialSnapshot: ActiveSnapshot;
  onStatusChange: (snapshot: OnboardingSnapshot) => void;
  onRestricted: () => void;
}) {
  const { draft, update } = useOnboardingDraft();
  const [step, setStep] = useState<ProfileStep>(() => initialStep(initialSnapshot));
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const [uploadPhase, setUploadPhase] = useState<PhotoUploadPhase>();
  const [photosChecking, setPhotosChecking] = useState(0);
  const [selfieCameraActive, setSelfieCameraActive] = useState(false);
  const [error, setError] = useState<SaveProblem>();
  const busy = useRef(false);
  const saved = useRef(initialSnapshot);
  const form = useRef<HTMLFormElement>(null);
  const focusHeading = useRef(false);
  const uploadCache = useRef(new WeakMap<File, CachedUploadState>());
  const uploadOperation = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    const abortUpload = () => uploadOperation.current?.abort();
    window.addEventListener("pagehide", abortUpload);
    return () => {
      window.removeEventListener("pagehide", abortUpload);
      abortUpload();
    };
  }, []);

  const markPhotoValidation = useCallback((active: boolean) => {
    setPhotosChecking((count) => count + (active ? 1 : -1));
  }, []);

  const focusStep = useCallback((section: HTMLElement | null) => {
    if (section && focusHeading.current) {
      focusHeading.current = false;
      window.scrollTo({ top: 0 });
      section.querySelector("h1")?.focus({ preventScroll: true });
    }
  }, []);

  function showStep(next: ProfileStep) {
    focusHeading.current = true;
    setAttempted(false);
    setError(undefined);
    setSelfieCameraActive(false);
    setStep(next);
  }

  async function acceptMutation(response: Promise<OnboardingSnapshot>) {
    const expectedRevision = saved.current.revision + 1;
    const next = await response;
    if (next.nextStep === "restricted") throw new ApiError(403, "ACCOUNT_RESTRICTED");
    if (
      next.revision !== expectedRevision ||
      ["approved", "under-review"].includes(next.nextStep)
    ) {
      throw new ApiError(412, "STALE_REVISION");
    }
    saved.current = next;
    return next;
  }

  async function uploadBatch(
    items: PendingUploadItem[],
    onItemReady: (key: string, view: NonNullable<ActiveSnapshot["profilePicture"]>) => void,
  ) {
    if (!items.length) return;
    const controller = new AbortController();
    uploadOperation.current = controller;
    try {
      await runMediaUploadBatch(
        items,
        uploadCache.current,
        controller.signal,
        setUploadPhase,
        onItemReady,
      );
    } finally {
      uploadOperation.current = undefined;
      setUploadPhase(undefined);
    }
  }

  async function savePhotos() {
    if (!draft.profilePicture) return;
    const pending: PendingUploadItem[] = [];
    let profilePictureId = draft.profilePicture.savedId;
    if (draft.profilePicture.file) {
      pending.push({ key: "profile", kind: "profile", file: draft.profilePicture.file });
    }

    const galleryIds = new Map<string, string>();
    for (const photo of draft.media) {
      if (photo.file) {
        pending.push({ key: photo.id, kind: "gallery", file: photo.file });
      } else if (photo.savedId) {
        galleryIds.set(photo.id, photo.savedId);
      }
    }

    await uploadBatch(pending, (key, view) => {
      if (key === "profile") {
        profilePictureId = view.id;
        update({ profilePicture: savedPhoto(view) });
      } else {
        galleryIds.set(key, view.id);
        update((current) => ({
          media: current.media.map((entry) => (entry.id === key ? savedPhoto(view) : entry)),
        }));
      }
    });

    if (!profilePictureId) throw new ApiError(503, "MEDIA_UNAVAILABLE");
    const nextMediaIds = draft.media.map((photo) => {
      const id = galleryIds.get(photo.id);
      if (!id) throw new ApiError(503, "MEDIA_UNAVAILABLE");
      return id;
    });

    const savedMediaIds = saved.current.media.map(({ id }) => id);
    const unchanged =
      profilePictureId === saved.current.profilePicture?.id &&
      nextMediaIds.length === savedMediaIds.length &&
      nextMediaIds.every((id, index) => id === savedMediaIds[index]);
    if (unchanged) return;

    const next = await acceptMutation(
      saveOnboardingPhotos(saved.current.revision, {
        profilePicture: profilePictureId,
        media: nextMediaIds,
      }),
    );
    update({
      profilePicture: next.profilePicture ? savedPhoto(next.profilePicture) : null,
      media: next.media.map(savedPhoto),
    });
  }

  async function checkUncertainWrite(problem: unknown) {
    try {
      const current = await loadOnboarding();
      if (
        current.nextStep === "restricted" ||
        current.nextStep === "under-review" ||
        current.nextStep === "approved"
      ) {
        onStatusChange(current);
      } else {
        setError(
          current.revision === saved.current.revision ? describeProblem(problem) : staleDraft,
        );
      }
    } catch (checkError) {
      if (checkError instanceof ApiError && [401, 403].includes(checkError.status)) {
        window.location.replace("/");
      } else {
        setError({
          message: "Couldn’t check whether your progress was saved. Reload to continue.",
          reload: true,
        });
      }
    }
  }

  async function runSave(action: () => Promise<void>) {
    if (busy.current || error?.reload) return;
    busy.current = true;
    setPending(true);
    setError(undefined);
    try {
      await action();
    } catch (problem) {
      if (problem instanceof DOMException && problem.name === "AbortError") return;
      if (problem instanceof ApiError && problem.status === 401) {
        window.location.replace("/");
      } else if (problem instanceof ApiError && problem.code === "ACCOUNT_RESTRICTED") {
        onRestricted();
      } else if (problem instanceof ApiError && problem.code === "VERIFICATION_SELFIE_REQUIRED") {
        update({ verificationSelfie: null });
        showStep("verification");
        setError({ message: "Your saved selfie expired. Take a new selfie to submit." });
      } else if (
        !(problem instanceof ApiError) ||
        (problem.status >= 500 &&
          !["MEDIA_UNAVAILABLE", "UPLOAD_FAILED", "UPLOADS_DISABLED"].includes(problem.code))
      ) {
        await checkUncertainWrite(problem);
      } else {
        setError(describeProblem(problem));
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const errorMessage = error && (
    <div className="grid w-full justify-items-center gap-2 py-2 text-center">
      <p className="text-sm text-destructive" role="alert">
        {error.message}
      </p>
      {error.reload && (
        <Button type="button" variant="outline" onClick={() => window.location.reload()}>
          Reload saved draft
        </Button>
      )}
    </div>
  );

  async function submitProfile(verificationSelfieId?: string) {
    const previous = saved.current;
    const review = await submitOnboarding(previous.revision, verificationSelfieId);
    if (review.status === "changes_requested") {
      const latest = await loadOnboarding();
      if (
        latest.nextStep === "restricted" ||
        latest.nextStep === "under-review" ||
        latest.nextStep === "approved"
      ) {
        onStatusChange(latest);
      } else {
        throw new ApiError(412, "STALE_REVISION");
      }
      return;
    }
    onStatusChange({
      ...previous,
      hasVerificationSelfie: true,
      review,
      nextStep: review.status === "approved" ? "approved" : "under-review",
    });
  }

  const stepIndex = profileSteps.findIndex(({ slug }) => slug === step);
  const errors = attempted ? validateStep(step, draft) : {};

  function continueSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || error?.reload || photosChecking > 0) return;
    if (Object.keys(validateStep(step, draft)).length > 0) {
      setAttempted(true);
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }

    void runSave(async () => {
      if (step === "details" || step === "preferences") {
        const { name, dateOfBirth, gender, preferences, bio, interests, relationshipIntention } =
          draft;
        const basics = {
          name: name.trim(),
          dateOfBirth,
          gender: gender || undefined,
        };
        const details =
          step === "details"
            ? basics
            : {
                ...basics,
                preferences,
                bio,
                interests,
                relationshipIntention: relationshipIntention || null,
              };
        await acceptMutation(saveOnboardingDetails(saved.current.revision, details));
      } else if (step === "photo") {
        await savePhotos();
      } else {
        let selfieId = draft.verificationSelfie?.savedId;
        if (draft.verificationSelfie?.file) {
          await uploadBatch(
            [{ key: "selfie", kind: "selfie", file: draft.verificationSelfie.file }],
            (_key, view) => {
              selfieId = view.id;
              update({ verificationSelfie: savedPhoto(view) });
            },
          );
        }
        await submitProfile(selfieId);
        return;
      }
      showStep(profileSteps[stepIndex + 1].slug);
    });
  }

  const previous = profileSteps[stepIndex - 1]?.slug;
  const isFinalStep = step === "verification";
  const hasSelfie = Boolean(draft.verificationSelfie);
  const showSubmit = !isFinalStep || (hasSelfie && !selfieCameraActive);
  const backClasses = "h-auto min-h-11 min-w-0 shrink py-2 text-left whitespace-normal";
  const changeReason =
    initialSnapshot.review?.status === "changes_requested"
      ? initialSnapshot.review.reason
      : undefined;
  return (
    <section
      key={step}
      ref={focusStep}
      className="flex flex-col text-base max-[768px]:flex-1"
      aria-label="Account setup"
    >
      <header className="pt-[15px]">
        <div className="flex min-h-11 items-center justify-between gap-2">
          {previous ? (
            <Button
              type="button"
              variant="ghost"
              className={backClasses}
              disabled={pending || error?.reload}
              onClick={() => showStep(previous)}
            >
              <ChevronLeft strokeWidth={1.8} aria-hidden="true" />
              Back
            </Button>
          ) : (
            <div inert={pending}>
              <SignOutButton />
            </div>
          )}
          <span className="shrink-0 text-right text-xs tracking-wide text-muted-foreground">
            Step {stepIndex + 1} of {profileSteps.length}
          </span>
        </div>
        <div className="mt-3.5 flex gap-[5px]" aria-hidden="true">
          {profileSteps.map(({ slug }, index) => (
            <span
              key={slug}
              className={cn(
                "h-[3px] flex-1 rounded-full",
                index <= stepIndex ? "bg-primary" : "bg-muted",
              )}
            />
          ))}
        </div>
      </header>
      <form
        className="@container flex flex-1 flex-col pt-[29px]"
        ref={form}
        noValidate
        onSubmit={continueSetup}
      >
        <div className="mb-6">
          <h1
            tabIndex={-1}
            className="mb-2.5 text-[1.75rem] leading-[1.2] font-semibold tracking-[-0.055em] text-balance wrap-anywhere focus:outline-none min-[1024px]:text-[2rem]"
          >
            {profileSteps[stepIndex].title}
            {isFinalStep && <RequiredMark />}
          </h1>
          <p className="leading-relaxed text-pretty text-muted-foreground">{descriptions[step]}</p>
        </div>
        {changeReason && (
          <div className="mb-5 rounded-lg border border-border p-4">
            <p className="font-medium">Changes requested</p>
            <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm text-muted-foreground">
              {changeReason}
            </p>
          </div>
        )}
        <div inert={pending || error?.reload} aria-busy={pending}>
          {step === "details" && <DetailsFields errors={errors} />}
          {step === "preferences" && <PreferenceFields errors={errors} />}
          {step === "photo" && (
            <PhotoFields errors={errors} onValidationChange={markPhotoValidation} />
          )}
          {step === "verification" && (
            <SelfieFields
              error={errors.verificationSelfie}
              onCameraActiveChange={setSelfieCameraActive}
            />
          )}
        </div>
        {(showSubmit || error || uploadPhase) && (
          <footer className="mt-auto pt-6 pb-[max(22px,env(safe-area-inset-bottom))]">
            {errorMessage}
            <p
              role="status"
              className={uploadPhase ? "pb-2 text-center text-sm text-muted-foreground" : "sr-only"}
            >
              {uploadPhase}
            </p>
            {showSubmit && (
              <Button
                type="submit"
                size="lg"
                disabled={pending || error?.reload || photosChecking > 0}
                className="h-auto min-h-11 w-full justify-between py-2 text-left whitespace-normal"
              >
                {pending
                  ? isFinalStep
                    ? "Submitting…"
                    : "Saving…"
                  : isFinalStep
                    ? "Submit"
                    : "Continue"}
                <ArrowRight aria-hidden="true" />
              </Button>
            )}
          </footer>
        )}
      </form>
    </section>
  );
}
