"use client";

import { profileConstants } from "@dating/constants";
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
  type PhotoUploadSlot,
  saveOnboardingDetails,
  saveOnboardingGallery,
  submitOnboarding,
} from "./onboarding-api";
import { type ProfileStep, profileSteps } from "./onboarding-config";
import {
  draftFromSnapshot,
  type OnboardingDraft,
  type ProfilePreview,
  profilePreview,
  savedPhoto,
  useOnboardingDraft,
  validateStep,
} from "./onboarding-draft";
import { DetailsFields, PreferenceFields, RequiredMark } from "./onboarding-fields";
import { maxImageMiB } from "./onboarding-image";
import { PhotoFields } from "./onboarding-media";
import { ProfileReview, SubmissionPreview } from "./onboarding-review";
import { SelfieFields } from "./onboarding-selfie";
import { createPhotoUpload, type PhotoUploadPhase } from "./onboarding-upload";

const descriptions: Record<ProfileStep, string> = {
  details: "Start with the basics so we can set up your profile.",
  preferences: "Tell us who you’d like to meet and what you’re looking for.",
  photo: "Choose a clear photo of yourself, then add a few more if you’d like.",
  verification: "Look straight at the camera in good lighting with one open hand beside your face.",
  review: "Check your details, preferences, and photos before previewing your submission.",
};

type OnboardingScreen =
  | { step: ProfileStep; beforeEdit?: { draft: OnboardingDraft; revision: number } }
  | { step: "preview"; profile: ProfilePreview };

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
}: {
  initialSnapshot: ActiveSnapshot;
  onStatusChange: (snapshot: OnboardingSnapshot) => void;
}) {
  const { draft, update } = useOnboardingDraft();
  const [screen, setScreen] = useState<OnboardingScreen>(() => ({
    step: initialStep(initialSnapshot),
  }));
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
  const uploadAttempt = useRef<ReturnType<typeof createPhotoUpload> | undefined>(undefined);
  const uploadOperation = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    const abortUpload = () => uploadOperation.current?.abort();
    window.addEventListener("pagehide", abortUpload);
    return () => {
      window.removeEventListener("pagehide", abortUpload);
      abortUpload();
    };
  }, []);

  useEffect(() => {
    const attempt = uploadAttempt.current;
    if (
      attempt &&
      draft.profilePicture?.file !== attempt.file &&
      draft.verificationSelfie !== attempt.file &&
      !draft.media.some((photo) => photo.file === attempt.file)
    ) {
      uploadAttempt.current = undefined;
    }
  }, [draft.profilePicture, draft.verificationSelfie, draft.media]);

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

  function showScreen(next: OnboardingScreen) {
    focusHeading.current = true;
    setAttempted(false);
    setError(undefined);
    setSelfieCameraActive(false);
    setScreen(next);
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

  async function uploadPhoto(slot: PhotoUploadSlot, file: File, replace?: string) {
    const revision = saved.current.revision;
    let attempt = uploadAttempt.current;
    if (
      attempt?.file !== file ||
      attempt.revision !== revision ||
      attempt.slot !== slot ||
      attempt.replace !== replace
    ) {
      attempt = createPhotoUpload(revision, slot, file, replace);
      uploadAttempt.current = attempt;
    }

    const controller = new AbortController();
    uploadOperation.current = controller;
    try {
      const next = await acceptMutation(
        attempt.run(controller.signal, setUploadPhase).then(({ committedRevision, snapshot }) => {
          if (committedRevision !== revision + 1) throw new ApiError(412, "STALE_REVISION");
          return snapshot;
        }),
      );
      uploadAttempt.current = undefined;
      return next;
    } finally {
      uploadOperation.current = undefined;
      setUploadPhase(undefined);
    }
  }

  async function savePhotos() {
    if (draft.profilePicture?.file) {
      const next = await uploadPhoto("profile", draft.profilePicture.file);
      if (!next.profilePicture) throw new ApiError(412, "STALE_REVISION");
      update({ profilePicture: savedPhoto(next.profilePicture) });
    }

    const wanted = new Set(draft.media.map((photo) => photo.savedId));
    const retained = saved.current.media.filter((id) => wanted.has(id));
    if (retained.length < saved.current.media.length) {
      await acceptMutation(saveOnboardingGallery(saved.current.revision, retained));
    }

    for (const photo of draft.media) {
      if (!photo.file) continue;
      const previous = saved.current;
      const index = photo.savedId ? previous.media.indexOf(photo.savedId) : previous.media.length;
      const next = await uploadPhoto("gallery", photo.file, photo.savedId);
      const savedId = next.media[index];
      if (!savedId || previous.media.includes(savedId)) throw new ApiError(412, "STALE_REVISION");
      update((current) => ({
        media: current.media.map((entry) => (entry.id === photo.id ? savedPhoto(savedId) : entry)),
      }));
    }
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
        window.location.reload();
      } else if (problem instanceof ApiError && problem.code === "VERIFICATION_SELFIE_REQUIRED") {
        update({ hasSavedSelfie: false, verificationSelfie: null });
        showScreen({ step: "verification" });
        setError({ message: "Your saved selfie expired. Take a new selfie to continue." });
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

  if (screen.step === "preview") {
    return (
      <section key="preview" ref={focusStep} className="pt-8" aria-label="Account setup">
        {errorMessage}
        <SubmissionPreview
          profile={screen.profile}
          onBack={() => showScreen({ step: "review" })}
          onSubmit={() =>
            void runSave(async () => {
              const previous = saved.current;
              const review = await submitOnboarding(previous.revision);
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
                review,
                nextStep: review.status === "approved" ? "approved" : "under-review",
              });
            })
          }
          pending={pending}
          disabled={error?.reload}
        />
      </section>
    );
  }

  const { step, beforeEdit } = screen;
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
    if (step === "review") {
      showScreen({ step: "preview", profile: profilePreview(draft) });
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
      } else if (draft.verificationSelfie) {
        await uploadPhoto("selfie", draft.verificationSelfie);
        update({ verificationSelfie: null, hasSavedSelfie: true });
      }
      showScreen({ step: beforeEdit ? "review" : profileSteps[stepIndex + 1].slug });
    });
  }

  const previous = beforeEdit ? "review" : profileSteps[stepIndex - 1]?.slug;
  const editWasSaved = beforeEdit && beforeEdit.revision !== saved.current.revision;
  const hasSelfie = Boolean(draft.verificationSelfie) || draft.hasSavedSelfie;
  const showSubmit = step !== "verification" || (hasSelfie && !selfieCameraActive);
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
              onClick={() => {
                if (beforeEdit)
                  update(editWasSaved ? draftFromSnapshot(saved.current) : beforeEdit.draft);
                showScreen({ step: previous });
              }}
            >
              <ChevronLeft strokeWidth={1.8} aria-hidden="true" />
              {editWasSaved ? "Back to review" : beforeEdit ? "Cancel edit" : "Back"}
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
            {step === "verification" && <RequiredMark />}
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
          {step === "review" && (
            <ProfileReview
              profile={profilePreview(draft)}
              onEdit={(step) =>
                showScreen({ step, beforeEdit: { draft, revision: saved.current.revision } })
              }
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
                  ? "Saving…"
                  : step === "review"
                    ? "Preview submission"
                    : beforeEdit
                      ? "Save and return to review"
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
