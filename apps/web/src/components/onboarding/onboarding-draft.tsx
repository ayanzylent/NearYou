"use client";

import { profileConstants } from "@dating/constants";
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import {
  type ActiveSnapshot,
  type Gender,
  type Intention,
  type Interest,
  loadOnboarding,
  type MediaView,
} from "./onboarding-api";
import type { ProfileStep } from "./onboarding-config";

export { genderLabels, intentionLabels, interestLabels } from "./onboarding-config";

const { minAge, maxAge, ageTimeZone, maxNameLength, maxBioLength, maxInterests } = profileConstants;

export type OnboardingPhoto =
  | { id: string; file: File; savedId?: string; url?: string; expiresAt?: string }
  | { id: string; file?: never; savedId: string; url: string; expiresAt: string };

export function savedPhoto(media: MediaView): OnboardingPhoto {
  return { id: media.id, savedId: media.id, url: media.url, expiresAt: media.expiresAt };
}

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
  interests: Interest[];
  profilePicture: OnboardingPhoto | null;
  media: OnboardingPhoto[];
  verificationSelfie: OnboardingPhoto | null;
};

export function draftFromSnapshot(snapshot: ActiveSnapshot): OnboardingDraft {
  const { details, profilePicture, media, verificationSelfie } = snapshot;
  return {
    name: details.name,
    dateOfBirth: details.dateOfBirth ?? "",
    gender: details.gender ?? "",
    preferences: details.preferences ?? {
      genders: [],
      ageRange: { min: minAge, max: maxAge },
    },
    relationshipIntention: details.relationshipIntention ?? "",
    bio: details.bio ?? "",
    interests: details.interests ?? [],
    profilePicture: profilePicture ? savedPhoto(profilePicture) : null,
    media: media.map(savedPhoto),
    verificationSelfie: verificationSelfie ? savedPhoto(verificationSelfie) : null,
  };
}

type DraftUpdate =
  | Partial<OnboardingDraft>
  | ((draft: OnboardingDraft) => Partial<OnboardingDraft>);

type OnboardingSession = {
  draft: OnboardingDraft;
  update: (values: DraftUpdate) => void;
  refreshMediaUrls: (failedUrl: string) => Promise<boolean>;
};

const DraftContext = createContext<OnboardingSession | null>(null);

function refreshSavedPhoto(
  photo: OnboardingPhoto | null,
  freshById: Map<string, MediaView>,
): OnboardingPhoto | null {
  if (!photo || photo.file) return photo;
  const fresh = freshById.get(photo.savedId);
  return fresh ? { ...photo, url: fresh.url, expiresAt: fresh.expiresAt } : photo;
}

export function OnboardingProvider({
  initialSnapshot,
  children,
}: {
  initialSnapshot: ActiveSnapshot;
  children: ReactNode;
}) {
  const [draft, setDraft] = useState(() => draftFromSnapshot(initialSnapshot));
  const attemptedRefreshUrls = useRef(new Set<string>());
  const activeRefresh = useRef<Promise<ActiveSnapshot | null> | null>(null);

  const update = useCallback((values: DraftUpdate) => {
    setDraft((current) => ({
      ...current,
      ...(typeof values === "function" ? values(current) : values),
    }));
  }, []);

  const refreshMediaUrls = useCallback(async (failedUrl: string) => {
    if (attemptedRefreshUrls.current.has(failedUrl)) return false;
    attemptedRefreshUrls.current.add(failedUrl);
    if (!activeRefresh.current) {
      activeRefresh.current = loadOnboarding()
        .then((snapshot) => (snapshot.nextStep === "restricted" ? null : snapshot))
        .catch(() => null)
        .finally(() => {
          activeRefresh.current = null;
        });
    }
    const snapshot = await activeRefresh.current;
    if (!snapshot) return false;
    const freshById = new Map<string, MediaView>();
    if (snapshot.profilePicture) freshById.set(snapshot.profilePicture.id, snapshot.profilePicture);
    for (const item of snapshot.media) freshById.set(item.id, item);
    if (snapshot.verificationSelfie) {
      freshById.set(snapshot.verificationSelfie.id, snapshot.verificationSelfie);
    }
    setDraft((current) => ({
      ...current,
      profilePicture: refreshSavedPhoto(current.profilePicture, freshById),
      media: current.media
        .map((photo) => refreshSavedPhoto(photo, freshById))
        .filter((photo): photo is OnboardingPhoto => photo !== null),
      verificationSelfie: refreshSavedPhoto(current.verificationSelfie, freshById),
    }));
    return true;
  }, []);

  return (
    <DraftContext.Provider value={{ draft, update, refreshMediaUrls }}>
      {children}
    </DraftContext.Provider>
  );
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
  timeZone: ageTimeZone,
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

export function birthDateError(dateOfBirth: string): string | undefined {
  const age = ageInIndia(dateOfBirth);
  if (age === null) return "Select a valid date of birth.";
  if (age < minAge) return `You must be ${minAge} or older to join.`;
}

function validAge(value: number) {
  return Number.isInteger(value) && value >= minAge && value <= maxAge;
}

export function validateStep(step: ProfileStep, draft: OnboardingDraft): StepErrors {
  const errors: StepErrors = {};
  if (step === "details") {
    const name = draft.name.trim();
    const dobError = birthDateError(draft.dateOfBirth);
    if (!name) errors.name = "Enter your name.";
    else if ([...name].length > maxNameLength) {
      errors.name = `Use ${maxNameLength} characters or fewer.`;
    }
    if (dobError) errors.dateOfBirth = dobError;
    if (!draft.gender) errors.gender = "Select your gender.";
  }
  if (step === "preferences") {
    const { genders, ageRange } = draft.preferences;
    if (genders.length === 0) errors.preferredGenders = "Select at least one option.";
    if (!validAge(ageRange.min)) {
      errors.min = `Choose a whole-number age from ${minAge} to ${maxAge}.`;
    }
    if (!validAge(ageRange.max)) {
      errors.max = `Choose a whole-number age from ${minAge} to ${maxAge}.`;
    } else if (!errors.min && ageRange.max < ageRange.min) {
      errors.max = "Maximum age must be at least the minimum age.";
    }
    if ([...draft.bio].length > maxBioLength) {
      errors.bio = `Use ${maxBioLength} characters or fewer.`;
    }
    if (draft.interests.length > maxInterests) {
      errors.interests = `Choose up to ${maxInterests} interests.`;
    }
  }
  if (step === "photo" && !draft.profilePicture)
    errors.profilePicture = "Add a main profile photo.";
  if (step === "verification" && !draft.verificationSelfie) {
    errors.verificationSelfie = "Take a selfie with your camera to submit.";
  }
  return errors;
}
