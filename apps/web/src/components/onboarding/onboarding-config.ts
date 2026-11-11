export const profileSteps = [
  { slug: "details", title: "Your details" },
  { slug: "preferences", title: "Dating preferences" },
  { slug: "photo", title: "Profile photos" },
  { slug: "verification", title: "Private verification" },
  { slug: "review", title: "Review your profile" },
] as const;

export type ProfileStep = (typeof profileSteps)[number]["slug"];
