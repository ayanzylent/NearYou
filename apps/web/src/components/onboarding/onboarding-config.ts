export const profileSteps = [
  { slug: "details", title: "Your details" },
  { slug: "preferences", title: "Dating preferences" },
  { slug: "photo", title: "Profile photos" },
  { slug: "verification", title: "Private verification" },
  { slug: "review", title: "Review your profile" },
] as const;

export type ProfileStep = (typeof profileSteps)[number]["slug"];

export const genderLabels = { female: "Woman", male: "Man", other: "Other" } as const;
export const intentionLabels = {
  long_term: "Long-term relationship",
  short_term: "Short-term relationship",
  open_to_either: "Open to either",
  figuring_it_out: "Figuring it out",
} as const;
