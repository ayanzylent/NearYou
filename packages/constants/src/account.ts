export const staffRoles = Object.freeze(["staff", "admin"] as const);
export const roles = Object.freeze(["member", ...staffRoles] as const);

export const reviewStates = Object.freeze(["pending", "changes_requested", "approved"] as const);
export const unrestrictedMemberStates = Object.freeze(["active", ...reviewStates] as const);
export const staffStates = Object.freeze(["under_review", "suspended", "banned"] as const);
export const accountStates = Object.freeze([
  ...unrestrictedMemberStates,
  "paused",
  "deactivated",
  ...staffStates,
] as const);

export const accountConstants = Object.freeze({
  roles,
  staffRoles,
  unrestrictedMemberStates,
  staffStates,
  accountStates,
});

export type StaffRole = (typeof staffRoles)[number];
export type Role = (typeof roles)[number];
export type ReviewStatus = (typeof reviewStates)[number];
export type UnrestrictedMemberState = (typeof unrestrictedMemberStates)[number];
export type StaffAccountStatus = (typeof staffStates)[number];
export type AccountStatus = (typeof accountStates)[number];
