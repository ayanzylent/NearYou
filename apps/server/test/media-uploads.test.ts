import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { Check } from "typebox/value";
import { initializeMediaAssetModel } from "../src/db/models/media-asset.model.js";
import { ApiError } from "../src/lib/http.js";
import type { MediaStore } from "../src/lib/storage.js";
import {
  createCompleteUploadsBody,
  createCompleteUploadsResponse,
  createReserveUploadsBody,
} from "../src/modules/media/media.schema.js";
import { reserveMediaUploads } from "../src/modules/media/media.service.js";
import { createOnboardingSchemas } from "../src/modules/onboarding/onboarding.schema.js";
import { constantsPlugin } from "../src/plugins/constants.plugin.js";

const validId1 = "507f1f77bcf86cd799439011";
const validId2 = "507f1f77bcf86cd799439012";
const validUuid1 = "11111111-1111-4111-8111-111111111111";
const validUuid2 = "22222222-2222-4222-8222-222222222222";

const unusedStore: MediaStore = {
  presignPut: async () => ({ putUrl: "", headers: {} }),
  presignGet: async () => ({ url: "", expiresAt: "" }),
  readHeader: async () => null,
  delete: async () => undefined,
};

test("batch media schemas enforce bounds, uniqueness, and decoupled item shapes", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);
  const { media } = app.constants;

  const reserveBody = createReserveUploadsBody(media);
  const completeBody = createCompleteUploadsBody(media);
  const completeResponse = createCompleteUploadsResponse(media);

  assert.equal(
    Check(reserveBody, {
      uploads: [
        {
          requestId: validUuid1,
          kind: "profile",
          contentType: "image/jpeg",
          sizeBytes: 1024,
        },
        {
          requestId: validUuid2,
          kind: "gallery",
          contentType: "image/png",
          sizeBytes: 2048,
        },
      ],
    }),
    true,
  );
  assert.equal(Check(reserveBody, { uploads: [] }), false);
  assert.equal(
    Check(reserveBody, {
      uploads: [
        {
          requestId: validUuid1,
          slot: "profile",
          contentType: "image/jpeg",
          sizeBytes: 1024,
        },
      ],
    }),
    false,
  );
  assert.equal(
    Check(reserveBody, {
      uploads: Array.from({ length: media.maxBatchUploadCount + 1 }, (_, index) => ({
        requestId: `11111111-1111-4111-8111-${String(index).padStart(12, "0")}`,
        kind: "gallery",
        contentType: "image/jpeg",
        sizeBytes: 1024,
      })),
    }),
    false,
  );

  assert.equal(Check(completeBody, { uploadIds: [validId1, validId2] }), true);
  assert.equal(Check(completeBody, { uploadIds: [validId1, validId1] }), false);
  assert.equal(Check(completeBody, { uploadIds: [] }), false);

  assert.equal(
    Check(completeResponse, {
      items: [
        {
          uploadId: validId1,
          kind: "profile",
          state: "ready",
          view: {
            id: validId1,
            url: "https://example.r2.cloudflarestorage.com/profile/1",
            expiresAt: "2026-12-05T06:00:00.000Z",
          },
        },
        {
          uploadId: validId2,
          kind: "gallery",
          state: "failed",
          code: "UPLOAD_NOT_RECEIVED",
        },
      ],
    }),
    true,
  );

  await app.close();
});

test("reserveMediaUploads rejects duplicate batch requestIds and oversized images before DB transactions", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);

  await assert.rejects(
    () =>
      reserveMediaUploads(
        validId1,
        {
          uploads: [
            {
              requestId: validUuid1,
              kind: "profile",
              contentType: "image/jpeg",
              sizeBytes: 1024,
            },
            {
              requestId: validUuid1.toUpperCase(),
              kind: "gallery",
              contentType: "image/jpeg",
              sizeBytes: 1024,
            },
          ],
        },
        unusedStore,
        true,
        app.constants,
      ),
    (error: unknown) =>
      error instanceof ApiError && error.statusCode === 400 && error.code === "INVALID_REQUEST",
  );

  await assert.rejects(
    () =>
      reserveMediaUploads(
        validId1,
        {
          uploads: [
            {
              requestId: validUuid1,
              kind: "profile",
              contentType: "image/jpeg",
              sizeBytes: app.constants.media.maxImageBytes + 1,
            },
          ],
        },
        unusedStore,
        true,
        app.constants,
      ),
    (error: unknown) =>
      error instanceof ApiError && error.statusCode === 413 && error.code === "IMAGE_TOO_LARGE",
  );

  await app.close();
});

test("MediaAsset model accepts ready state without revision or replace fields", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);
  const MediaAsset = initializeMediaAssetModel(app.constants.media);

  const now = new Date("2026-12-05T06:00:00.000Z");
  const doc = new MediaAsset({
    ownerId: validId1,
    kind: "gallery",
    requestId: validUuid1,
    contentType: "image/jpeg",
    sizeBytes: 4096,
    state: "ready",
    createdAt: now,
    uploadExpiredAt: new Date(now.getTime() + 60_000),
    deleteAfter: new Date(now.getTime() + 3_600_000),
  });
  await doc.validate();

  assert.equal("revision" in MediaAsset.schema.paths, false);
  assert.equal("replace" in MediaAsset.schema.paths, false);

  await app.close();
});

test("onboarding photos and submit schemas enforce atomic photos contract", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);
  const { photosBody, submitBody } = createOnboardingSchemas(app.constants);

  assert.equal(Check(photosBody, { profilePicture: validId1, media: [validId2] }), true);
  assert.equal(Check(photosBody, { profilePicture: validId1, media: [] }), true);
  assert.equal(Check(photosBody, { media: [validId2] }), false);
  assert.equal(Check(photosBody, { profilePicture: validId1, media: [validId2, validId2] }), false);

  assert.equal(Check(submitBody, {}), true);
  assert.equal(Check(submitBody, { verificationSelfieId: validId1 }), true);
  assert.equal(Check(submitBody, { verificationSelfieId: "bad" }), false);

  await app.close();
});
