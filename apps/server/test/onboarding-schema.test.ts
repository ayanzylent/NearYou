import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { Check } from "typebox/value";
import { initializeProfileModel } from "../src/db/models/profile.model.js";
import { createOnboardingSchemas } from "../src/modules/onboarding/onboarding.schema.js";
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
