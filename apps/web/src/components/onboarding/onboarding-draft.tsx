"use client";

import { profileConstants } from "@nearyou/constants";
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import type { OnboardingDraft, OnboardingPhoto } from "@/lib/profile-validation";
import { type ActiveSnapshot, loadOnboarding, type MediaView } from "./onboarding-api";

export {
  ageInIndia,
  birthDateError,
  type OnboardingDraft,
  type OnboardingPhoto,
  type StepErrors,
  validateDetailsFields,
  validatePhotoFields,
  validatePreferenceFields,
  validateStep,
} from "@/lib/profile-validation";
export { genderLabels, intentionLabels, interestLabels } from "./onboarding-config";

const { minAge, maxAge } = profileConstants;

export type ProfileMediaSnapshot = {
  profilePicture?: MediaView;
  media: MediaView[];
  verificationSelfie?: MediaView;
};

export type ProfileSnapshotInput = ProfileMediaSnapshot & {
  details: ActiveSnapshot["details"];
};

export function savedPhoto(media: MediaView): OnboardingPhoto {
  return { id: media.id, savedId: media.id, url: media.url, expiresAt: media.expiresAt };
}

export function draftFromSnapshot(snapshot: ProfileSnapshotInput): OnboardingDraft {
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
  refreshSnapshot,
  children,
}: {
  initialSnapshot: ProfileSnapshotInput;
  refreshSnapshot?: () => Promise<ProfileMediaSnapshot | null>;
  children: ReactNode;
}) {
  const [draft, setDraft] = useState(() => draftFromSnapshot(initialSnapshot));
  const attemptedRefreshUrls = useRef(new Set<string>());
  const activeRefresh = useRef<Promise<ProfileMediaSnapshot | null> | null>(null);

  const update = useCallback((values: DraftUpdate) => {
    setDraft((current) => ({
      ...current,
      ...(typeof values === "function" ? values(current) : values),
    }));
  }, []);

  const refreshMediaUrls = useCallback(
    async (failedUrl: string) => {
      if (attemptedRefreshUrls.current.has(failedUrl)) return false;
      attemptedRefreshUrls.current.add(failedUrl);
      if (!activeRefresh.current) {
        const loadMedia =
          refreshSnapshot ??
          (() =>
            loadOnboarding()
              .then((snapshot) => (snapshot.nextStep === "restricted" ? null : snapshot))
              .catch(() => null));
        activeRefresh.current = loadMedia().finally(() => {
          activeRefresh.current = null;
        });
      }
      const snapshot = await activeRefresh.current;
      if (!snapshot) return false;
      const freshById = new Map<string, MediaView>();
      if (snapshot.profilePicture)
        freshById.set(snapshot.profilePicture.id, snapshot.profilePicture);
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
    },
    [refreshSnapshot],
  );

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
