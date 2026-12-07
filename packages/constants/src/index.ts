import { accountConstants } from "./account.js";
import { appConstants } from "./app.js";
import { chatConstants, chatReportsConstants } from "./chat.js";
import { mediaConstants } from "./media.js";
import { onboardingConstants } from "./onboarding.js";
import { displayTimeZone, profileConstants } from "./profile.js";
import { profileReviewConstants } from "./profile-review.js";
import { staffConstants } from "./staff.js";

/** Shared public domain constants, limits, and canonical vocabulary across web and server. */
export const sharedConstants = Object.freeze({
  app: appConstants,
  account: accountConstants,
  profile: profileConstants,
  onboarding: onboardingConstants,
  profileReview: profileReviewConstants,
  media: mediaConstants,
  chat: chatConstants,
  chatReports: chatReportsConstants,
  staff: staffConstants,
  locale: Object.freeze({ displayTimeZone }),
});

export type SharedConstants = typeof sharedConstants;

export * from "./account.js";
export * from "./app.js";
export * from "./chat.js";
export * from "./media.js";
export * from "./onboarding.js";
export * from "./profile.js";
export * from "./profile-review.js";
export * from "./staff.js";
