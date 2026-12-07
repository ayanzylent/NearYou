import {
  type AccountStatus,
  accountStates,
  type OnboardingNextStep,
  type Role,
  roles,
} from "@nearyou/constants";

export function parseRole(value: unknown): Role | undefined {
  return typeof value === "string" ? roles.find((entry) => entry === value) : undefined;
}

export function parseAccountStatus(value: unknown): AccountStatus | undefined {
  return typeof value === "string" ? accountStates.find((entry) => entry === value) : undefined;
}

export function accountHomePath(role: Role, status: AccountStatus): string {
  if (role !== "member") {
    if (status === "active") return "/staff/profile-reviews";
    return status === "banned" ? "/banned" : "/suspended";
  }

  switch (status) {
    case "approved":
      return "/discover";
    case "pending":
      return "/review";
    case "banned":
      return "/banned";
    case "suspended":
      return "/suspended";
    case "active":
    case "changes_requested":
      return "/onboarding";
  }
}

export function onboardingSnapshotRoute(snapshot: {
  status: string;
  nextStep: OnboardingNextStep;
}): string {
  switch (snapshot.nextStep) {
    case "approved":
      return "/discover";
    case "under-review":
      return "/review";
    case "restricted":
      return snapshot.status === "banned" ? "/banned" : "/suspended";
    default:
      return "/onboarding";
  }
}
