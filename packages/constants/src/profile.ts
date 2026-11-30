export const genders = Object.freeze(["male", "female", "other"] as const);
export const intentions = Object.freeze([
  "long_term",
  "short_term",
  "open_to_either",
  "figuring_it_out",
] as const);

export const displayTimeZone = "Asia/Kolkata";

export const profileConstants = Object.freeze({
  genders,
  intentions,
  minAge: 18,
  maxAge: 100,
  ageTimeZone: displayTimeZone,
  maxNameLength: 80,
  maxBioLength: 500,
  maxInterestLength: 40,
  maxInterests: 12,
  maxGalleryImages: 6,
});

export type Gender = (typeof genders)[number];
export type Intention = (typeof intentions)[number];
