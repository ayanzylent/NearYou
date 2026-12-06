import type {
  Gender,
  ImageContentType,
  Intention,
  Interest,
  MediaKind,
  OnboardingNextStep,
  ProfileStep,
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
  submittedRevision?: number;
  status: ReviewStatus;
  submittedAt?: string;
  decidedAt?: string;
  reason?: string;
};

export type MediaView = {
  id: string;
  url: string;
  expiresAt: string;
};

export type OnboardingSnapshot =
  | { status: string; nextStep: Extract<OnboardingNextStep, "restricted"> }
  | {
      status: UnrestrictedMemberState;
      nextStep: Exclude<OnboardingNextStep, "restricted">;
      revision: number;
      details: DatingDetails;
      profilePicture?: MediaView;
      media: MediaView[];
      verificationSelfie?: MediaView;
      hasVerificationSelfie: boolean;
      review?: Review;
    };

export type ActiveSnapshot = Exclude<OnboardingSnapshot, { nextStep: "restricted" }>;
export type EditableSnapshot = ActiveSnapshot & { nextStep: ProfileStep };
export type UnderReviewSnapshot = ActiveSnapshot & { nextStep: "under-review" };

export type PhotoUploadKind = MediaKind;
export type PhotoContentType = ImageContentType;

export type MediaUploadDescriptor = {
  requestId: string;
  kind: PhotoUploadKind;
  contentType: PhotoContentType;
  sizeBytes: number;
};

export type MediaUploadReservation = {
  requestId: string;
  uploadId: string;
  putUrl: string;
  headers: Record<string, string>;
  uploadExpiredAt: string;
};

export type MediaCompletionItem =
  | {
      uploadId: string;
      kind: PhotoUploadKind;
      state: "ready" | "attached";
      view: MediaView;
    }
  | {
      uploadId: string;
      kind: PhotoUploadKind;
      state: "failed";
      code: string;
    };

type DetailsInput = Omit<DatingDetails, "relationshipIntention"> & {
  dateOfBirth: string;
  relationshipIntention?: Intention | null;
};

type PhotosInput = {
  profilePicture: string;
  media: string[];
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

export function saveOnboardingPhotos(revision: number, photos: PhotosInput) {
  return onboardingMutation("photos", revision, jsonMutation("PUT", photos));
}

export function reserveMediaUploads(uploads: MediaUploadDescriptor[], signal: AbortSignal) {
  return memberApi<{ uploads: MediaUploadReservation[] }>(`${mediaPath}/uploads`, {
    ...jsonMutation("POST", { uploads }),
    signal,
  });
}

export function completeMediaUploads(uploadIds: string[], signal: AbortSignal) {
  return memberApi<{ items: MediaCompletionItem[] }>(`${mediaPath}/uploads/complete`, {
    ...jsonMutation("POST", { uploadIds }),
    signal,
  });
}

export function submitOnboarding(revision: number, verificationSelfieId?: string) {
  return memberApi<Review>(
    `${onboardingPath}/submit`,
    revisionRequest(
      revision,
      jsonMutation("POST", verificationSelfieId ? { verificationSelfieId } : {}),
    ),
  );
}

function onboardingMutation<T = OnboardingSnapshot>(
  path: string,
  revision: number,
  options: RequestInit,
) {
  return memberApi<T>(`${onboardingPath}/${path}`, revisionRequest(revision, options));
}
