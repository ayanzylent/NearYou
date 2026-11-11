"use client";

import { ArrowRight, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type ProfileStep, profileSteps } from "./onboarding-config";
import {
  type OnboardingDraft,
  type ProfilePreview,
  profilePreview,
  useOnboardingDraft,
  validateStep,
} from "./onboarding-draft";
import { DetailsFields, PreferenceFields, RequiredMark } from "./onboarding-fields";
import { PhotoFields } from "./onboarding-media";
import { ProfileReview, SubmissionPreview } from "./onboarding-review";
import { SelfieFields } from "./onboarding-selfie";

const descriptions: Record<ProfileStep, string> = {
  details: "Start with the basics so we can set up your profile.",
  preferences: "Tell us who you’d like to meet and what you’re looking for.",
  photo: "Choose a clear photo of yourself, then add a few more if you’d like.",
  verification:
    "Use good lighting and look straight at the camera. Raise one open hand beside your face and keep both fully in frame.",
  review: "Check your details, preferences, and photos before previewing your submission.",
};

type OnboardingScreen =
  | { step: ProfileStep; beforeEdit?: OnboardingDraft }
  | { step: "preview"; profile: ProfilePreview };

export function OnboardingView() {
  const { draft, update } = useOnboardingDraft();
  const [screen, setScreen] = useState<OnboardingScreen>({ step: "details" });
  const [attempted, setAttempted] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const focusHeading = useRef(false);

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
    setScreen(next);
  }

  if (screen.step === "preview") {
    return (
      <section key="preview" ref={focusStep} className="pt-8" aria-label="Account setup">
        <SubmissionPreview profile={screen.profile} onBack={() => showScreen({ step: "review" })} />
      </section>
    );
  }

  const { step, beforeEdit } = screen;
  const stepIndex = profileSteps.findIndex(({ slug }) => slug === step);
  const errors = attempted ? validateStep(step, draft) : {};

  function continueSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
    showScreen({ step: beforeEdit ? "review" : profileSteps[stepIndex + 1].slug });
  }

  const previous = beforeEdit ? "review" : profileSteps[stepIndex - 1]?.slug;
  const backClasses = "h-auto min-h-11 min-w-0 shrink py-2 text-left whitespace-normal";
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
              onClick={() => {
                if (beforeEdit) update(beforeEdit);
                showScreen({ step: previous });
              }}
            >
              <ChevronLeft strokeWidth={1.8} aria-hidden="true" />
              {beforeEdit ? "Cancel edit" : "Back"}
            </Button>
          ) : (
            <Button asChild variant="ghost" className={backClasses}>
              <Link href="/">
                <ChevronLeft strokeWidth={1.8} aria-hidden="true" />
                Back
              </Link>
            </Button>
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
        {step === "details" && <DetailsFields errors={errors} />}
        {step === "preferences" && <PreferenceFields errors={errors} />}
        {step === "photo" && <PhotoFields errors={errors} />}
        {step === "verification" && <SelfieFields error={errors.verificationSelfie} />}
        {step === "review" && (
          <ProfileReview
            profile={profilePreview(draft)}
            onEdit={(step) => showScreen({ step, beforeEdit: draft })}
          />
        )}
        <footer className="mt-auto pt-6 pb-[max(22px,env(safe-area-inset-bottom))]">
          <Button
            type="submit"
            size="lg"
            className="h-auto min-h-11 w-full justify-between py-2 text-left whitespace-normal"
          >
            {step === "review"
              ? "Preview submission"
              : beforeEdit
                ? "Save and return to review"
                : "Continue"}
            <ArrowRight aria-hidden="true" />
          </Button>
        </footer>
      </form>
    </section>
  );
}
