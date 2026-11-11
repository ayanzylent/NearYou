"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import type { ProfileStep } from "./onboarding-config";

// Values match the onboarding API's dating details and media limits.
export const genderLabels = { female: "Woman", male: "Man", other: "Other" } as const;
export const intentionLabels = {
  long_term: "Long-term relationship",
  short_term: "Short-term relationship",
  open_to_either: "Open to either",
  figuring_it_out: "Figuring it out",
} as const;
export const maxBioLength = 500;
export const maxGalleryImages = 6;
export const minPreferredAge = 18;
export const maxPreferredAge = 100;

type Gender = keyof typeof genderLabels;
type Intention = keyof typeof intentionLabels;

export type OnboardingDraft = {
  name: string;
  dateOfBirth: string;
  gender: Gender | "";
  preferences: {
    genders: Gender[];
    ageRange: { min: number; max: number };
  };
  relationshipIntention: Intention | "";
  bio: string;
  interests: string[];
  profilePicture: File | null;
  media: { id: number; file: File }[];
  verificationSelfie: File | null;
};

const emptyDraft: OnboardingDraft = {
  name: "",
  dateOfBirth: "",
  gender: "",
  preferences: { genders: [], ageRange: { min: minPreferredAge, max: maxPreferredAge } },
  relationshipIntention: "",
  bio: "",
  interests: [],
  profilePicture: null,
  media: [],
  verificationSelfie: null,
};

export type ProfilePreview = Omit<OnboardingDraft, "verificationSelfie"> & {
  hasVerificationSelfie: boolean;
};

export function profilePreview({
  verificationSelfie,
  ...details
}: OnboardingDraft): ProfilePreview {
  return {
    ...details,
    hasVerificationSelfie: Boolean(verificationSelfie),
  };
}

type DraftUpdate =
  | Partial<OnboardingDraft>
  | ((draft: OnboardingDraft) => Partial<OnboardingDraft>);

type OnboardingSession = {
  draft: OnboardingDraft;
  update: (values: DraftUpdate) => void;
};

const DraftContext = createContext<OnboardingSession | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState(emptyDraft);

  function update(values: DraftUpdate) {
    setDraft((current) => ({
      ...current,
      ...(typeof values === "function" ? values(current) : values),
    }));
  }

  return <DraftContext.Provider value={{ draft, update }}>{children}</DraftContext.Provider>;
}

export function useOnboardingDraft() {
  const session = useContext(DraftContext);
  if (!session) throw new Error("Onboarding draft requires OnboardingProvider");
  return session;
}

export type StepErrors = Partial<
  Record<keyof OnboardingDraft | "preferredGenders" | "min" | "max", string>
>;

const indiaCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function ageInIndia(birthDate: string, now = new Date()): number | null {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(birthDate) || birthDate.startsWith("0000")) {
    return null;
  }
  const parsed = new Date(`${birthDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== birthDate) {
    return null;
  }
  const today = indiaCalendar.formatToParts(now);
  const year = today.find(({ type }) => type === "year")?.value;
  const month = today.find(({ type }) => type === "month")?.value;
  const day = today.find(({ type }) => type === "day")?.value;
  if (!year || !month || !day || birthDate > `${year}-${month}-${day}`) return null;
  const beforeBirthday = `${month}-${day}` < birthDate.slice(5);
  return Number(year) - parsed.getUTCFullYear() - Number(beforeBirthday);
}

function validAge(value: number) {
  return Number.isInteger(value) && value >= minPreferredAge && value <= maxPreferredAge;
}

export function validateStep(step: ProfileStep, draft: OnboardingDraft): StepErrors {
  const errors: StepErrors = {};
  if (step === "details") {
    const name = draft.name.trim();
    const age = ageInIndia(draft.dateOfBirth);
    if (!name) errors.name = "Enter your name.";
    else if ([...name].length > 80) errors.name = "Use 80 characters or fewer.";
    if (age === null) errors.dateOfBirth = "Select a valid date of birth.";
    else if (age < 18) errors.dateOfBirth = "You must be 18 or older to join.";
    if (!draft.gender) errors.gender = "Select your gender.";
  }
  if (step === "preferences") {
    const { genders, ageRange } = draft.preferences;
    if (genders.length === 0) errors.preferredGenders = "Select at least one option.";
    if (!validAge(ageRange.min)) errors.min = "Choose a whole-number age from 18 to 100.";
    if (!validAge(ageRange.max)) errors.max = "Choose a whole-number age from 18 to 100.";
    else if (!errors.min && ageRange.max < ageRange.min) {
      errors.max = "Maximum age must be at least the minimum age.";
    }
    if ([...draft.bio].length > maxBioLength) errors.bio = "Use 500 characters or fewer.";
  }
  if (step === "photo" && !draft.profilePicture)
    errors.profilePicture = "Add a main profile photo.";
  if (step === "verification" && !draft.verificationSelfie) {
    errors.verificationSelfie = "Take a selfie with your camera to continue.";
  }
  return errors;
}
