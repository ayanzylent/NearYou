import type {
  Gender,
  ImageContentType,
  Intention,
  Interest,
  MediaKind,
  OnboardingNextStep,
  ReviewStatus,
  UnrestrictedMemberState,
} from "@dating/constants";
import { jsonMutation, memberApi } from "@/lib/member-api";

export type { Gender, Intention, Interest };

type DatingDetails = {
  name: string;
  dateOfBirth?: string;
  gender?: Gender;
  preferences?: { genders: Gender[]; ageRange: { min: number; max: number } };
  relationshipIntention?: Intention;
  bio?: string;
  interests?: Interest[];
};

type Review = {
  id: string;
  status: ReviewStatus;
  reason?: string;
};

export type OnboardingSnapshot =
  | { status: string; nextStep: Extract<OnboardingNextStep, "restricted"> }
  | {
      status: UnrestrictedMemberState;
      nextStep: Exclude<OnboardingNextStep, "restricted">;
      revision: number;
      details: DatingDetails;
      profilePicture?: string;
      media: string[];
      verificationSelfie?: string;
      hasVerificationSelfie: boolean;
      review?: Review;
    };

export type ActiveSnapshot = Exclude<OnboardingSnapshot, { nextStep: "restricted" }>;

export type PhotoUploadSlot = MediaKind;
export type PhotoContentType = ImageContentType;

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
  uploadExpiredAt: string;
};

type PhotoUploadCompletion = {
  state: "attached";
  assetId: string;
  committedRevision: number;
  snapshot: OnboardingSnapshot;
};

type DetailsInput = Omit<DatingDetails, "relationshipIntention"> & {
  dateOfBirth: string;
  relationshipIntention?: Intention | null;
};

export const onboardingPath = "onboarding";
const mediaPath = "media";

function revisionRequest(revision: number, options: RequestInit): RequestInit {
  const headers = new Headers(options.headers);
  headers.set("If-Match", `"${revision}"`);
  return { ...options, headers };
}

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
  return memberApi<PhotoUploadReservation>(
    `${mediaPath}/uploads`,
    revisionRequest(revision, { ...jsonMutation("POST", request), signal }),
  );
}

export function completePhotoUpload(revision: number, uploadId: string, signal: AbortSignal) {
  return memberApi<PhotoUploadCompletion>(
    `${mediaPath}/uploads/${encodeURIComponent(uploadId)}/complete`,
    revisionRequest(revision, { ...jsonMutation("POST", {}), signal }),
  );
}

export function submitOnboarding(revision: number) {
  return memberApi<Review>(
    `${onboardingPath}/submit`,
    revisionRequest(revision, { method: "POST" }),
  );
}

export function onboardingImage(id: string) {
  return `/api/v1/${onboardingPath}/media/${encodeURIComponent(id)}`;
}

function onboardingMutation<T = OnboardingSnapshot>(
  path: string,
  revision: number,
  options: RequestInit,
) {
  return memberApi<T>(`${onboardingPath}/${path}`, revisionRequest(revision, options));
}
