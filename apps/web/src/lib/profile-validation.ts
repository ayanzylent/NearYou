import {
  type Gender,
  type Intention,
  type Interest,
  type ProfileStep,
  profileConstants,
} from "@nearyou/constants";

const { minAge, maxAge, ageTimeZone, maxNameLength, maxBioLength, maxInterests } = profileConstants;

export type OnboardingPhoto =
  | { id: string; file: File; savedId?: string; url?: string; expiresAt?: string }
  | { id: string; file?: never; savedId: string; url: string; expiresAt: string };

export type OnboardingDraft = {
  name: string;
  dateOfBirth: string;
  gender: Gender | "";
  preferences: {
    genders: Gender[];
    ageRange: { min: number; max: number };
  };
  relationshipIntention: Intention | "";
  bio: string;
  interests: Interest[];
  profilePicture: OnboardingPhoto | null;
  media: OnboardingPhoto[];
  verificationSelfie: OnboardingPhoto | null;
};

export type StepErrors = Partial<
  Record<keyof OnboardingDraft | "preferredGenders" | "min" | "max", string>
>;

const indiaCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: ageTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function ageInIndia(birthDate: string, now = new Date()): number | null {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(birthDate) || birthDate.startsWith("0000")) {
    return null;
  }
  const parsed = new Date(`${birthDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== birthDate) {
    return null;
  }
  const today = indiaCalendar.formatToParts(now);
  const year = today.find(({ type }) => type === "year")?.value;
  const month = today.find(({ type }) => type === "month")?.value;
  const day = today.find(({ type }) => type === "day")?.value;
  if (!year || !month || !day || birthDate > `${year}-${month}-${day}`) return null;
  const beforeBirthday = `${month}-${day}` < birthDate.slice(5);
  return Number(year) - parsed.getUTCFullYear() - Number(beforeBirthday);
}

export function birthDateError(dateOfBirth: string, now = new Date()): string | undefined {
  const age = ageInIndia(dateOfBirth, now);
  if (age === null) return "Select a valid date of birth.";
  if (age < minAge) return `You must be ${minAge} or older to join.`;
}

function validAge(value: number) {
  return Number.isInteger(value) && value >= minAge && value <= maxAge;
}

export function validateDetailsFields(
  draft: Pick<OnboardingDraft, "name" | "dateOfBirth" | "gender">,
  now = new Date(),
): StepErrors {
  const errors: StepErrors = {};
  const name = draft.name.trim();
  const dobError = birthDateError(draft.dateOfBirth, now);
  if (!name) errors.name = "Enter your name.";
  else if ([...name].length > maxNameLength) {
    errors.name = `Use ${maxNameLength} characters or fewer.`;
  }
  if (dobError) errors.dateOfBirth = dobError;
  if (!draft.gender) errors.gender = "Select your gender.";
  return errors;
}

export function validatePreferenceFields(
  draft: Pick<OnboardingDraft, "preferences" | "bio" | "interests">,
): StepErrors {
  const errors: StepErrors = {};
  const { genders, ageRange } = draft.preferences;
  if (genders.length === 0) errors.preferredGenders = "Select at least one option.";
  if (!validAge(ageRange.min)) {
    errors.min = `Choose a whole-number age from ${minAge} to ${maxAge}.`;
  }
  if (!validAge(ageRange.max)) {
    errors.max = `Choose a whole-number age from ${minAge} to ${maxAge}.`;
  } else if (!errors.min && ageRange.max < ageRange.min) {
    errors.max = "Maximum age must be at least the minimum age.";
  }
  if ([...draft.bio].length > maxBioLength) {
    errors.bio = `Use ${maxBioLength} characters or fewer.`;
  }
  if (draft.interests.length > maxInterests) {
    errors.interests = `Choose up to ${maxInterests} interests.`;
  }
  return errors;
}

export function validatePhotoFields(draft: Pick<OnboardingDraft, "profilePicture">): StepErrors {
  if (!draft.profilePicture) return { profilePicture: "Add a main profile photo." };
  return {};
}

export function validateStep(step: ProfileStep, draft: OnboardingDraft): StepErrors {
  if (step === "details") return validateDetailsFields(draft);
  if (step === "preferences") return validatePreferenceFields(draft);
  if (step === "photo") return validatePhotoFields(draft);
  if (step === "verification" && !draft.verificationSelfie) {
    return { verificationSelfie: "Take a selfie with your camera to submit." };
  }
  return {};
}
