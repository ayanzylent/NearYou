import type { Gender, Intention, Interest } from "@nearyou/constants";
import type { MediaView } from "@/components/onboarding/onboarding-api";
import { approvedMemberApi, jsonMutation, revisionRequest } from "@/lib/member-api";

export type AccountDetails = {
  name: string;
  dateOfBirth: string;
  gender: Gender;
  preferences: { genders: Gender[]; ageRange: { min: number; max: number } };
  relationshipIntention?: Intention;
  bio?: string;
  interests: Interest[];
};

export type AccountSnapshot = {
  id: string;
  email?: string;
  authProviders: string[];
  revision: number;
  details: AccountDetails;
  profilePicture?: MediaView;
  media: MediaView[];
};

export type AccountDetailsInput = Omit<AccountDetails, "bio" | "relationshipIntention"> & {
  bio?: string | null;
  relationshipIntention?: Intention | null;
};

export type AccountPhotosInput = {
  profilePicture: string;
  media: string[];
};

export function loadAccount(signal?: AbortSignal) {
  return approvedMemberApi<AccountSnapshot>("account", signal ? { signal } : undefined);
}

export function saveAccountDetails(revision: number, details: AccountDetailsInput) {
  return approvedMemberApi<AccountSnapshot>(
    "account/details",
    revisionRequest(revision, jsonMutation("PUT", details)),
  );
}

export function saveAccountPhotos(revision: number, photos: AccountPhotosInput) {
  return approvedMemberApi<AccountSnapshot>(
    "account/photos",
    revisionRequest(revision, jsonMutation("PUT", photos)),
  );
}

export function deleteOwnAccount() {
  return approvedMemberApi<{ deleted: true }>("account", { method: "DELETE" });
}
