export const genders = Object.freeze(["male", "female", "other"] as const);
export const intentions = Object.freeze([
  "long_term",
  "short_term",
  "open_to_either",
  "figuring_it_out",
] as const);
export const interests = Object.freeze([
  "music",
  "movies",
  "reading",
  "cooking",
  "travel",
  "fitness",
  "sports",
  "outdoors",
  "gaming",
  "photography",
  "artAndCulture",
  "dancing",
] as const);

export type Gender = (typeof genders)[number];
export type Intention = (typeof intentions)[number];
export type Interest = (typeof interests)[number];

export const interestLabels = Object.freeze({
  music: "Music",
  movies: "Movies",
  reading: "Reading",
  cooking: "Cooking",
  travel: "Travel",
  fitness: "Fitness",
  sports: "Sports",
  outdoors: "Outdoors",
  gaming: "Gaming",
  photography: "Photography",
  artAndCulture: "Art and Culture",
  dancing: "Dancing",
} as const satisfies Record<Interest, string>);

export const displayTimeZone = "Asia/Kolkata";

export const profileConstants = Object.freeze({
  genders,
  intentions,
  interests,
  interestLabels,
  minAge: 18,
  maxAge: 60,
  ageTimeZone: displayTimeZone,
  maxNameLength: 80,
  maxBioLength: 500,
  maxInterests: 12,
  maxGalleryImages: 6,
});
