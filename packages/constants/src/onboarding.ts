export const profileStepSlugs = Object.freeze([
  "details",
  "preferences",
  "photo",
  "verification",
  "review",
] as const);

export const onboardingNextSteps = Object.freeze([
  "restricted",
  ...profileStepSlugs,
  "under-review",
  "approved",
] as const);

export const onboardingConstants = Object.freeze({
  profileStepSlugs,
  onboardingNextSteps,
});

export type ProfileStep = (typeof profileStepSlugs)[number];
export type OnboardingNextStep = (typeof onboardingNextSteps)[number];
