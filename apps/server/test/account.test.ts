import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { Check } from "typebox/value";
import { ApiError } from "../src/lib/http.js";
import type { MediaStore } from "../src/lib/storage.js";
import { createAccountSchemas } from "../src/modules/account/account.schema.js";
import { saveAccountDetails } from "../src/modules/account/account.service.js";
import { constantsPlugin } from "../src/plugins/constants.plugin.js";

const validId1 = "507f1f77bcf86cd799439011";
const validId2 = "507f1f77bcf86cd799439012";

const unusedStore: MediaStore = {
  presignPut: async () => ({ putUrl: "", headers: {} }),
  presignGet: async () => ({ url: "", expiresAt: "" }),
  readHeader: async () => null,
  delete: async () => undefined,
};

test("account schemas require approved profile identity fields and enforce photo/response contracts", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);
  const { detailsBody, photosBody, accountSnapshot, deleteAccountResponse } = createAccountSchemas(
    app.constants,
  );

  const validDetails = {
    name: "Asha",
    dateOfBirth: "2000-05-15",
    gender: "female",
    preferences: { genders: ["male"], ageRange: { min: 22, max: 32 } },
    bio: "Weekend hikes",
    interests: ["music", "artAndCulture"],
    relationshipIntention: "long_term",
  };

  assert.equal(Check(detailsBody, validDetails), true);
  assert.equal(
    Check(detailsBody, {
      ...validDetails,
      bio: null,
      interests: null,
      relationshipIntention: null,
    }),
    true,
  );
  assert.equal(Check(detailsBody, { name: "Asha", dateOfBirth: "2000-05-15" }), false);
  assert.equal(Check(detailsBody, { ...validDetails, extra: true }), false);

  assert.equal(Check(photosBody, { profilePicture: validId1, media: [validId2] }), true);
  assert.equal(Check(photosBody, { profilePicture: validId1, media: [] }), true);
  assert.equal(Check(photosBody, { media: [validId2] }), false);
  assert.equal(Check(photosBody, { profilePicture: validId1, media: [validId2, validId2] }), false);

  assert.equal(
    Check(accountSnapshot, {
      id: validId1,
      email: "asha@example.com",
      authProviders: ["google"],
      revision: 3,
      details: {
        name: "Asha",
        dateOfBirth: "2000-05-15",
        gender: "female",
        preferences: { genders: ["male"], ageRange: { min: 22, max: 32 } },
        interests: ["music"],
      },
      profilePicture: {
        id: validId1,
        url: "https://bucket.example.r2.cloudflarestorage.com/profile/507f1f77bcf86cd799439011",
        expiresAt: "2026-12-06T12:15:00.000Z",
      },
      media: [],
    }),
    true,
  );
  assert.equal("status" in accountSnapshot.properties, false);
  assert.equal(Check(deleteAccountResponse, { deleted: true }), true);
  assert.equal(Check(deleteAccountResponse, { deleted: false }), false);

  await app.close();
});

test("saveAccountDetails rejects underage birth dates, blank names, and inverted age ranges before DB writes", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);

  await assert.rejects(
    () =>
      saveAccountDetails(
        validId1,
        1,
        {
          name: "Asha",
          dateOfBirth: "2015-05-15",
          gender: "female",
          preferences: { genders: ["male"], ageRange: { min: 22, max: 30 } },
        },
        unusedStore,
        app.constants,
      ),
    (error: unknown) =>
      error instanceof ApiError && error.statusCode === 422 && error.code === "ADULT_REQUIRED",
  );

  await assert.rejects(
    () =>
      saveAccountDetails(
        validId1,
        1,
        {
          name: "   ",
          dateOfBirth: "2000-05-15",
          gender: "female",
          preferences: { genders: ["male"], ageRange: { min: 22, max: 30 } },
        },
        unusedStore,
        app.constants,
      ),
    (error: unknown) =>
      error instanceof ApiError && error.statusCode === 422 && error.code === "INVALID_NAME",
  );

  await assert.rejects(
    () =>
      saveAccountDetails(
        validId1,
        1,
        {
          name: "Asha",
          dateOfBirth: "2000-05-15",
          gender: "female",
          preferences: { genders: ["male"], ageRange: { min: 34, max: 25 } },
        },
        unusedStore,
        app.constants,
      ),
    (error: unknown) =>
      error instanceof ApiError && error.statusCode === 422 && error.code === "INVALID_AGE_RANGE",
  );

  await app.close();
});
