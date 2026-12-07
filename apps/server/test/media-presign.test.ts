import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { ApiError } from "../src/lib/http.js";
import {
  createR2Store,
  type MediaStore,
  quantizedGetSigningWindow,
  signMediaView,
} from "../src/lib/storage.js";
import { constantsPlugin } from "../src/plugins/constants.plugin.js";

test("quantizedGetSigningWindow produces stable buckets and bounded remaining lifetimes", () => {
  const bucketMs = 5 * 60 * 1000;
  const lifetimeMs = 15 * 60 * 1000;

  const start = quantizedGetSigningWindow(
    new Date("2026-12-04T10:00:01.000Z"),
    lifetimeMs,
    bucketMs,
  );
  const end = quantizedGetSigningWindow(new Date("2026-12-04T10:04:59.999Z"), lifetimeMs, bucketMs);
  const next = quantizedGetSigningWindow(
    new Date("2026-12-04T10:05:00.000Z"),
    lifetimeMs,
    bucketMs,
  );

  assert.equal(start.signingDate.toISOString(), "2026-12-04T10:00:00.000Z");
  assert.equal(start.expiresAt, "2026-12-04T10:15:00.000Z");
  assert.equal(start.expiresInSeconds, 900);
  assert.equal(start.cacheMaxAgeSeconds, 600);
  assert.deepEqual(start, end);

  assert.equal(next.signingDate.toISOString(), "2026-12-04T10:05:00.000Z");
  assert.equal(next.expiresAt, "2026-12-04T10:20:00.000Z");
});

test("createR2Store.presignGet signs deterministic R2 URLs per bucket and isolates selfie TTL", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);

  const store = createR2Store(
    {
      R2_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
      R2_ACCESS_KEY_ID: "test-access-key",
      R2_SECRET_ACCESS_KEY: "test-secret-key",
      R2_BUCKET: "nearyou-private",
    },
    app.constants.media,
  );
  assert.equal("get" in store, false);

  const first = await store.presignGet({
    key: "profile/507f1f77bcf86cd799439011",
    kind: "profile",
    now: new Date("2026-12-04T10:00:12.000Z"),
  });
  const second = await store.presignGet({
    key: "profile/507f1f77bcf86cd799439011",
    kind: "profile",
    now: new Date("2026-12-04T10:04:58.000Z"),
  });
  assert.equal(first.url, second.url);
  assert.equal(first.expiresAt, "2026-12-04T10:15:00.000Z");

  const parsedProfile = new URL(first.url);
  assert.equal(
    parsedProfile.origin,
    "https://nearyou-private.0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com",
  );
  assert.equal(parsedProfile.pathname, "/profile/507f1f77bcf86cd799439011");
  assert.equal(parsedProfile.searchParams.get("X-Amz-Expires"), "900");
  assert.equal(parsedProfile.searchParams.get("response-cache-control"), "private, max-age=600");

  const selfie = await store.presignGet({
    key: "selfie/507f1f77bcf86cd799439012",
    kind: "selfie",
    now: new Date("2026-12-04T10:00:12.000Z"),
  });
  assert.equal(selfie.expiresAt, "2026-12-04T10:10:00.000Z");
  const parsedSelfie = new URL(selfie.url);
  assert.equal(parsedSelfie.searchParams.get("X-Amz-Expires"), "600");
  assert.equal(parsedSelfie.searchParams.get("response-cache-control"), "private, max-age=300");

  await app.close();
});

test("signMediaView wraps signing errors as 503 MEDIA_UNAVAILABLE with cause", async () => {
  const rootCause = new Error("Signer misconfigured");
  const brokenStore: MediaStore = {
    presignPut: async () => ({ putUrl: "", headers: {} }),
    presignGet: async () => {
      throw rootCause;
    },
    readHeader: async () => null,
    delete: async () => undefined,
  };

  await assert.rejects(
    () => signMediaView(brokenStore, "507f1f77bcf86cd799439011", "profile"),
    (error: unknown) =>
      error instanceof ApiError &&
      error.statusCode === 503 &&
      error.code === "MEDIA_UNAVAILABLE" &&
      error.cause === rootCause,
  );
});
