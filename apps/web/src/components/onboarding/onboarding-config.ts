import {
  type Gender,
  type Intention,
  interestLabels,
  type ProfileStep,
  profileStepSlugs,
} from "@dating/constants";

const stepTitles = {
  details: "Your details",
  preferences: "Dating preferences",
  photo: "Profile photos",
  verification: "Private verification",
  review: "Review your profile",
} as const satisfies Record<ProfileStep, string>;

export const profileSteps = profileStepSlugs.map((slug) => ({
  slug,
  title: stepTitles[slug],
}));

export type { ProfileStep };
export { interestLabels };

export const genderLabels = {
  female: "Woman",
  male: "Man",
  other: "Other",
} as const satisfies Record<Gender, string>;

export const intentionLabels = {
  long_term: "Long-term relationship",
  short_term: "Short-term relationship",
  open_to_either: "Open to either",
  figuring_it_out: "Figuring it out",
} as const satisfies Record<Intention, string>;
