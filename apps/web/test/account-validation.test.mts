import assert from "node:assert/strict";
import test from "node:test";
import {
  type OnboardingDraft,
  validateDetailsFields,
  validatePhotoFields,
  validatePreferenceFields,
  validateStep,
} from "../src/lib/profile-validation.ts";

function createValidDraft(): OnboardingDraft {
  return {
    name: "Asha",
    dateOfBirth: "2000-05-15",
    gender: "female",
    preferences: {
      genders: ["male"],
      ageRange: { min: 22, max: 32 },
    },
    relationshipIntention: "long_term",
    bio: "Coffee and long walks.",
    interests: ["music", "reading"],
    profilePicture: {
      id: "507f1f77bcf86cd799439011",
      savedId: "507f1f77bcf86cd799439011",
      url: "https://example.com/profile.jpg",
      expiresAt: "2026-12-06T12:15:00.000Z",
    },
    media: [],
    verificationSelfie: null,
  };
}

test("validateDetailsFields validates name, adult date of birth, and gender", () => {
  const valid = createValidDraft();
  const now = new Date("2026-12-06T00:00:00.000Z");
  assert.deepEqual(validateDetailsFields(valid, now), {});

  const invalid = validateDetailsFields(
    { name: "   ", dateOfBirth: "2012-01-01", gender: "" },
    now,
  );
  assert.equal(invalid.name, "Enter your name.");
  assert.equal(invalid.dateOfBirth, "You must be 18 or older to join.");
  assert.equal(invalid.gender, "Select your gender.");
});

test("validatePreferenceFields validates preferred genders, age range, bio, and interests", () => {
  const valid = createValidDraft();
  assert.deepEqual(validatePreferenceFields(valid), {});

  const invalid = validatePreferenceFields({
    preferences: { genders: [], ageRange: { min: 35, max: 25 } },
    bio: "a".repeat(501),
    interests: [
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
      "music",
    ],
  });
  assert.equal(invalid.preferredGenders, "Select at least one option.");
  assert.equal(invalid.max, "Maximum age must be at least the minimum age.");
  assert.ok(invalid.bio);
  assert.ok(invalid.interests);
});

test("validatePhotoFields and validateStep require a main profile photo", () => {
  const valid = createValidDraft();
  assert.deepEqual(validatePhotoFields(valid), {});
  assert.deepEqual(validateStep("photo", { ...valid, profilePicture: null }), {
    profilePicture: "Add a main profile photo.",
  });
});
