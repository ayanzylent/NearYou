import { jsonMutation, memberApi } from "@/lib/member-api";
import type { ProfileStep } from "./onboarding-config";

export type Gender = "female" | "male" | "other";
export type Intention = "long_term" | "short_term" | "open_to_either" | "figuring_it_out";

type DatingDetails = {
  name: string;
  dateOfBirth?: string;
  gender?: Gender;
  preferences?: { genders: Gender[]; ageRange: { min: number; max: number } };
  relationshipIntention?: Intention;
  bio?: string;
  interests?: string[];
};

type Review = {
  id: string;
  status: "pending" | "changes_requested" | "approved";
  reason?: string;
};

export type OnboardingSnapshot =
  | { status: string; nextStep: "restricted" }
  | {
      status: "active" | Review["status"];
      nextStep: ProfileStep | "under-review" | "approved";
      revision: number;
      details: DatingDetails;
      profilePicture?: string;
      media: string[];
      hasVerificationSelfie: boolean;
      review?: Review;
    };

export type ActiveSnapshot = Exclude<OnboardingSnapshot, { nextStep: "restricted" }>;

export type PhotoUploadSlot = "profile-picture" | "gallery" | "verification-selfie";
export type PhotoContentType = "image/jpeg" | "image/png" | "image/webp";

type PhotoUploadRequest = {
  requestId: string;
  slot: PhotoUploadSlot;
  replace?: string;
  contentType: PhotoContentType;
  sizeBytes: number;
};

export type PhotoUploadReservation = {
  uploadId: string;
  putUrl: string;
  headers: Record<string, string>;
  putExpiresAt: string;
  completeBy: string;
};

type PhotoUploadCompletion = {
  state: "attached";
  assetId: string;
  committedRevision: number;
  snapshot: OnboardingSnapshot;
};

type DetailsInput = Omit<DatingDetails, "relationshipIntention"> & {
  dateOfBirth: string;
  adultConfirmed: true;
  relationshipIntention?: Intention | null;
};

export const onboardingPath = "user/onboarding";

export function loadOnboarding() {
  return memberApi<OnboardingSnapshot>(onboardingPath);
}

export function saveOnboardingDetails(revision: number, details: DetailsInput) {
  return onboardingMutation("details", revision, jsonMutation("PUT", details));
}

export function saveOnboardingGallery(revision: number, media: string[]) {
  return onboardingMutation("gallery", revision, jsonMutation("PUT", { media }));
}

export function reservePhotoUpload(
  revision: number,
  request: PhotoUploadRequest,
  signal: AbortSignal,
) {
  return onboardingMutation<PhotoUploadReservation>("media/uploads", revision, {
    ...jsonMutation("POST", request),
    signal,
  });
}

export function completePhotoUpload(revision: number, uploadId: string, signal: AbortSignal) {
  return onboardingMutation<PhotoUploadCompletion>(
    `media/uploads/${encodeURIComponent(uploadId)}/complete`,
    revision,
    { ...jsonMutation("POST", {}), signal },
  );
}

export function submitOnboarding(revision: number) {
  return memberApi<Review>(`${onboardingPath}/submit`, {
    method: "POST",
    headers: { "If-Match": `"${revision}"` },
  });
}

export function onboardingImage(id: string) {
  return `/api/v1/${onboardingPath}/media/${encodeURIComponent(id)}`;
}

function onboardingMutation<T = OnboardingSnapshot>(
  path: string,
  revision: number,
  options: RequestInit,
) {
  const headers = new Headers(options.headers);
  headers.set("If-Match", `"${revision}"`);
  return memberApi<T>(`${onboardingPath}/${path}`, { ...options, headers });
}
