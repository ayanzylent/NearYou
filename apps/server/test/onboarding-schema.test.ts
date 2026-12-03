import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { Types } from "mongoose";
import { Check } from "typebox/value";
import { initializeProfileModel } from "../src/db/models/profile.model.js";
import { createOnboardingSchemas } from "../src/modules/onboarding/onboarding.schema.js";
import { nextOnboardingStep, ownerImageFilter } from "../src/modules/onboarding/onboarding.service.js";
import { constantsPlugin } from "../src/plugins/constants.plugin.js";

test("onboarding details schema omits adultConfirmed and validates interests enum", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);
  const { detailsBody } = createOnboardingSchemas(app.constants);

  assert.equal(
    Check(detailsBody, {
      name: "Asha",
      dateOfBirth: "2000-05-15",
      interests: ["artAndCulture", "music"],
    }),
    true,
  );
  assert.equal(
    Check(detailsBody, {
      name: "Asha",
      dateOfBirth: "2000-05-15",
      adultConfirmed: true,
    }),
    false,
  );
  assert.equal(
    Check(detailsBody, {
      name: "Asha",
      dateOfBirth: "2000-05-15",
      interests: ["Art and Culture"],
    }),
    false,
  );

  await app.close();
});

test("Profile Mongoose model enforces interests enum values", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);
  const Profile = initializeProfileModel(app.constants.profile);

  const valid = new Profile({
    _id: "507f1f77bcf86cd799439011",
    interests: ["artAndCulture", "music"],
  });
  await valid.validate();

  const invalid = new Profile({
    _id: "507f1f77bcf86cd799439012",
    interests: ["Art"],
  });
  await assert.rejects(
    () => invalid.validate(),
    (error: unknown) =>
      typeof error === "object" &&
      error !== null &&
      "errors" in error &&
      typeof error.errors === "object" &&
      error.errors !== null &&
      "interests.0" in error.errors,
  );

  await app.close();
});

test("onboarding snapshot schema and nextOnboardingStep end at verification without review step", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);
  const { onboardingSnapshot } = createOnboardingSchemas(app.constants);

  assert.equal(Check(onboardingSnapshot, { status: "active", nextStep: "verification" }), true);
  assert.equal(
    Check(onboardingSnapshot, {
      status: "active",
      nextStep: "verification",
      verificationSelfie: "507f1f77bcf86cd799439011",
      hasVerificationSelfie: true,
    }),
    true,
  );
  assert.equal(Check(onboardingSnapshot, { status: "active", nextStep: "review" }), false);
  assert.equal(
    nextOnboardingStep({
      hasDetails: true,
      hasPreferences: true,
      hasProfilePicture: true,
    }),
    "verification",
  );
  assert.equal(
    nextOnboardingStep({
      reviewStatus: "changes_requested",
      hasDetails: true,
      hasPreferences: true,
      hasProfilePicture: true,
    }),
    "verification",
  );
  assert.equal(
    nextOnboardingStep({
      reviewStatus: "pending",
      hasDetails: true,
      hasPreferences: true,
      hasProfilePicture: true,
    }),
    "under-review",
  );

  await app.close();
});

test("ownerImageFilter allows active draft and locked selfies while hiding rejected selfies", () => {
  const ownerId = "507f1f77bcf86cd799439011";
  const now = new Date("2026-12-03T12:00:00.000Z");
  const draftSelfieId = new Types.ObjectId("507f1f77bcf86cd799439012");
  const rejectedSelfieId = new Types.ObjectId("507f1f77bcf86cd799439013");
  const profileId = new Types.ObjectId("507f1f77bcf86cd799439014");

  const baseProfile = {
    _id: ownerId,
    interests: [],
    media: [],
    revision: 2,
    profilePicture: profileId,
    verificationSelfieId: draftSelfieId,
    createdAt: now,
    updatedAt: now,
  };

  assert.deepEqual(
    ownerImageFilter(
      ownerId,
      draftSelfieId.toHexString(),
      { profile: baseProfile, review: null },
      now,
    ),
    {
      _id: draftSelfieId,
      ownerId,
      kind: "selfie",
      state: "attached",
      deleteAfter: { $gt: now },
    },
  );

  assert.equal(
    ownerImageFilter(
      ownerId,
      rejectedSelfieId.toHexString(),
      {
        profile: { ...baseProfile, verificationSelfieId: rejectedSelfieId },
        review: {
          _id: new Types.ObjectId("507f1f77bcf86cd799439015"),
          profileId: ownerId,
          submittedRevision: 1,
          status: "changes_requested",
          verificationSelfieId: rejectedSelfieId,
          submittedAt: now,
        },
      },
      now,
    ),
    null,
  );

  assert.deepEqual(
    ownerImageFilter(
      ownerId,
      draftSelfieId.toHexString(),
      {
        profile: baseProfile,
        review: {
          _id: new Types.ObjectId("507f1f77bcf86cd799439015"),
          profileId: ownerId,
          submittedRevision: 1,
          status: "changes_requested",
          verificationSelfieId: rejectedSelfieId,
          submittedAt: now,
        },
      },
      now,
    ),
    {
      _id: draftSelfieId,
      ownerId,
      kind: "selfie",
      state: "attached",
      deleteAfter: { $gt: now },
    },
  );

  assert.deepEqual(
    ownerImageFilter(
      ownerId,
      rejectedSelfieId.toHexString(),
      {
        profile: { ...baseProfile, verificationSelfieId: rejectedSelfieId },
        review: {
          _id: new Types.ObjectId("507f1f77bcf86cd799439015"),
          profileId: ownerId,
          submittedRevision: 1,
          status: "pending",
          verificationSelfieId: rejectedSelfieId,
          submittedAt: now,
        },
      },
      now,
    ),
    {
      _id: rejectedSelfieId,
      ownerId,
      kind: "selfie",
      state: "attached",
    },
  );
});
