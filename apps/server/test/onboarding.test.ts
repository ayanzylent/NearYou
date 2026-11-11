import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { test } from "node:test";
import { makeSignature } from "better-auth/crypto";
import type { InjectOptions } from "fastify";
import sharp from "sharp";
import { buildServer } from "../src/app.js";
import { type IntegrationConfig, readConfig } from "../src/config/env.js";
import { cleanMedia } from "../src/jobs/media-cleanup.js";
import { openDatabase } from "../src/lib/database.js";
import type { MediaStore } from "../src/lib/storage.js";
import {
  grantStaffRole,
  removeAccount,
} from "../src/modules/account-moderation/account-moderation.service.js";
import { validateBirthDate } from "../src/modules/onboarding/onboarding.service.js";
import { authTransport, createAuth, registerAuth } from "../src/plugins/auth.js";

const webOrigin = "http://localhost:3000";
const onboarding = "/api/v1/user/onboarding";
const reviewPath = "/api/v1/admin/reviews";
const headers = { origin: webOrigin };

test("validates environment and preserves the scaffold health contract", async (t) => {
  assert.throws(() => readConfig({ WEB_ORIGIN: "https://example.com/private" }), /WEB_ORIGIN/);
  assert.throws(() => readConfig({ PORT: "0" }), /PORT/);
  assert.throws(() => readConfig({ MONGODB_URI: "mongodb://localhost" }), /onboarding environment/);
  const app = await buildServer(readConfig({}), { logger: false });
  t.after(() => app.close());
  assert.deepEqual((await app.inject("/health")).json(), { status: "ok" });
  assert.equal((await app.inject("/health/ready")).statusCode, 503);
  assert.deepEqual((await app.inject(onboarding)).json(), {
    success: false,
    error: "ONBOARDING_NOT_CONFIGURED",
    statusCode: 503,
  });
});

test("checks the 18th birthday against the Indian calendar date", () => {
  assert.throws(
    () => validateBirthDate("2008-11-09", new Date("2026-11-08T18:29:59.000Z")),
    /ADULT_REQUIRED/,
  );
  validateBirthDate("2008-11-09", new Date("2026-11-08T18:30:00.000Z"));
  assert.throws(
    () => validateBirthDate("2007-02-29", new Date("2026-11-09")),
    /INVALID_BIRTH_DATE/,
  );
  assert.throws(
    () => validateBirthDate("2026-12-01", new Date("2026-11-09")),
    /INVALID_BIRTH_DATE/,
  );
});

test("forwards the OAuth callback and individual Set-Cookie headers", async (t) => {
  const app = await buildServer(readConfig({}), { logger: false });
  t.after(() => app.close());
  registerAuth(
    app,
    {
      async handle(request) {
        assert.equal(request.url, `${webOrigin}/api/auth/callback/google?code=test`);
        assert.equal(request.headers.get("cookie"), "state=abc");
        const response = new Response(null, {
          status: 302,
          headers: { location: `${webOrigin}/onboarding/details` },
        });
        response.headers.append("set-cookie", "state=; Max-Age=0; Path=/");
        response.headers.append("set-cookie", "session=test; HttpOnly; Path=/");
        return response;
      },
      async sessionUserId() {
        return undefined;
      },
    },
    webOrigin,
  );
  const result = await app.inject({
    url: "/api/auth/callback/google?code=test",
    headers: { cookie: "state=abc" },
  });
  assert.equal(result.statusCode, 302);
  assert.equal(result.headers.location, `${webOrigin}/onboarding/details`);
  assert.deepEqual(result.headers["set-cookie"], [
    "state=; Max-Age=0; Path=/",
    "session=test; HttpOnly; Path=/",
  ]);
});

const testMongoUri = process.env.TEST_MONGODB_URI;
test("onboarding, staff decisions, restrictions and retention with real MongoDB", {
  skip: testMongoUri ? false : "Set TEST_MONGODB_URI to a development replica set",
}, async (t) => {
  const uri = testMongoUri?.match(/^(mongodb(?:\+srv)?:\/\/[^/?#]+)(?:\/[^?#]*)?(\?[^#]*)?$/);
  assert.ok(uri, "TEST_MONGODB_URI must be a MongoDB connection string");
  const databaseName = `dating_onboarding_test_${randomBytes(8).toString("hex")}`;
  const config: IntegrationConfig = {
    mongoUri: `${uri[1]}/${databaseName}${uri[2] ?? ""}`,
    authSecret: "test-only-not-a-deployment-secret-123456789",
    googleClientId: "test",
    googleClientSecret: "test",
    r2AccountId: "0".repeat(32),
    r2AccessKeyId: "test",
    r2SecretAccessKey: "test",
    r2Bucket: "test",
    launchNeighborhood: "Test Neighborhood",
  };
  const database = await openDatabase(config.mongoUri);
  const files = new Map<string, Buffer>();
  let failDelete = false;
  const storage: MediaStore = {
    async put(key, body) {
      files.set(key, body);
    },
    async get(key) {
      const body = files.get(key);
      if (!body) throw new Error("Missing test image");
      return Readable.from([body]);
    },
    async delete(key) {
      if (failDelete) throw new Error("Transient test storage error");
      files.delete(key);
    },
  };
  let currentTime = new Date("2026-11-09T00:00:00.000Z");
  const now = () => currentTime;
  const betterAuth = createAuth(database, config, webOrigin);
  const context = await betterAuth.$context;
  const auth = authTransport(betterAuth);
  const services = { config, database, storage, auth, now };
  const app = await buildServer(
    { ...readConfig({}), integration: config },
    { database, auth, storage, now, cleanup: false, logger: false },
  );
  t.after(async () => {
    await app.close();
    await database.db.dropDatabase();
    await database.connection.close();
  });

  async function newSession(userId: string) {
    const session = await context.internalAdapter.createSession(userId);
    assert.ok(session);
    const signed = await makeSignature(session.token, config.authSecret);
    return `${context.authCookies.sessionToken.name}=${session.token}.${signed}`;
  }
  async function newUser(name: string) {
    const user = await context.internalAdapter.createUser({
      name,
      email: `${name}@example.test`,
      emailVerified: true,
    });
    return { id: user.id, cookie: await newSession(user.id) };
  }
  const member = await newUser("member");
  const other = await newUser("other");
  const staff = await newUser("staff");
  await grantStaffRole(database, staff.id, "admin");
  const request = (options: InjectOptions, cookie = member.cookie) =>
    app.inject({ ...options, headers: { ...headers, cookie, ...options.headers } });
  const snapshot = async () => (await request({ url: onboarding })).json().data;

  assert.equal((await app.inject(onboarding)).statusCode, 401);
  assert.equal((await app.inject("/health/ready")).statusCode, 200);
  assert.equal((await snapshot()).nextStep, "details");
  const details = {
    name: "Confirmed Name",
    dateOfBirth: "2008-11-09",
    adultConfirmed: true,
    gender: "male",
    preferences: { genders: ["female", "other"], ageRange: { min: 18, max: 28 } },
  };
  const save = (revision: number, payload = details) =>
    request({
      method: "PUT",
      url: `${onboarding}/details`,
      headers: { "if-match": `"${revision}"` },
      payload,
    });
  const invalid = await save(0, {
    ...details,
    preferences: { ...details.preferences, genders: ["female", "female"] },
  });
  assert.deepEqual(invalid.json(), { success: false, error: "INVALID_REQUEST", statusCode: 400 });
  assert.equal((await save(0, { ...details, dateOfBirth: "2008-11-10" })).statusCode, 422);
  assert.equal((await save(0)).statusCode, 200);
  const edits = await Promise.all([save(1), save(1, { ...details, name: "Another Name" })]);
  assert.deepEqual(edits.map(({ statusCode }) => statusCode).sort(), [200, 412]);
  assert.equal(
    (await request({ url: "/api/auth/get-session" })).json().user.dateOfBirth,
    undefined,
  );
  assert.equal(
    (await request({ method: "POST", url: "/api/auth/update-user", payload: { name: "Bypass" } }))
      .statusCode,
    404,
  );
  assert.equal((await request({ method: "POST", url: "/api/auth/sign-out" })).statusCode, 200);
  assert.equal((await request({ url: onboarding })).statusCode, 401);
  member.cookie = await newSession(member.id);
  assert.equal((await snapshot()).nextStep, "photo");

  const image = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const upload = (slot: string, revision: number, bytes = image) =>
    request({
      method: "POST",
      url: `${onboarding}/media/${slot}`,
      headers: {
        "if-match": `"${revision}"`,
        "content-type": "multipart/form-data; boundary=dating-test",
      },
      payload: Buffer.concat([
        Buffer.from(
          '--dating-test\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n',
        ),
        bytes,
        Buffer.from("\r\n--dating-test--\r\n"),
      ]),
    });
  assert.equal((await upload("profile-picture", 2, Buffer.from("not an image"))).statusCode, 422);
  assert.equal(
    (await upload("profile-picture", 2, Buffer.alloc(8 * 1024 * 1024 + 1))).statusCode,
    413,
  );
  const picture = await upload("profile-picture", 2);
  assert.equal(picture.statusCode, 200, picture.body);
  const pictureId = picture.json().data.profilePicture;
  assert.equal(
    (await request({ url: `${onboarding}/media/${pictureId}` }, other.cookie)).statusCode,
    404,
  );
  assert.equal(
    (await request({ url: `${onboarding}/media/${pictureId}` })).headers["content-type"],
    "image/jpeg",
  );
  for (let revision = 3; revision < 9; revision += 1) {
    assert.equal((await upload("gallery", revision)).statusCode, 200);
  }
  assert.equal((await upload("gallery", 9)).statusCode, 409);
  assert.equal((await upload("verification-selfie", 9)).statusCode, 200);
  const beforeReview = await snapshot();
  assert.equal(beforeReview.nextStep, "review");
  assert.equal(beforeReview.details.relationshipIntention, undefined);
  const submit = (revision: number) =>
    request({
      method: "POST",
      url: `${onboarding}/submit`,
      headers: { "if-match": `"${revision}"` },
    });
  const submissions = await Promise.all([submit(10), submit(10)] as const);
  for (const result of submissions) assert.equal(result.statusCode, 200, result.body);
  const first = submissions[0].json().data.id;
  assert.equal(submissions[1].json().data.id, first);
  assert.equal((await snapshot()).nextStep, "under-review");
  assert.equal((await save(11)).statusCode, 409);
  assert.equal((await request({ url: reviewPath })).statusCode, 403);

  const reviewDetails = (await request({ url: `${reviewPath}/${first}` }, staff.cookie)).json()
    .data;
  assert.equal(reviewDetails.gender, "male");
  assert.equal(reviewDetails.dateOfBirth, undefined);
  const firstSelfie = reviewDetails.verificationSelfieId;
  assert.equal((await request({ url: `${onboarding}/media/${firstSelfie}` })).statusCode, 404);
  assert.equal(
    (await request({ url: `${reviewPath}/${first}/media/${firstSelfie}` }, staff.cookie))
      .statusCode,
    200,
  );
  const decide = (id: string, status: string) =>
    request(
      {
        method: "POST",
        url: `${reviewPath}/${id}/decision`,
        payload: {
          status,
          ...(status === "changes_requested" && { reason: "Use a clearer photo." }),
        },
      },
      staff.cookie,
    );
  const decisions = await Promise.all([
    decide(first, "changes_requested"),
    decide(first, "changes_requested"),
  ]);
  assert.deepEqual(decisions.map(({ statusCode }) => statusCode).sort(), [200, 409]);
  assert.equal(
    (await request({ url: `${reviewPath}/${first}/media/${firstSelfie}` }, staff.cookie))
      .statusCode,
    404,
  );
  assert.equal((await snapshot()).nextStep, "verification");
  assert.equal((await submit(11)).statusCode, 422);
  assert.equal((await upload("verification-selfie", 11)).statusCode, 200);
  const oldAsset = await database.models.Media.findById(firstSelfie).orFail().lean();
  assert.equal(oldAsset.state, "attached");
  assert.ok(files.has(oldAsset.objectKey));
  const secondSubmission = await submit(12);
  assert.equal(secondSubmission.statusCode, 200, secondSubmission.body);
  const second = secondSubmission.json().data.id;
  assert.equal((await decide(second, "approved")).statusCode, 200);
  failDelete = true;
  await cleanMedia(services, app.log);
  assert.equal(
    (await database.models.Media.findById(firstSelfie).orFail()).state,
    "delete_pending",
  );
  failDelete = false;
  currentTime = new Date(currentTime.getTime() + 60_000);
  await cleanMedia(services, app.log);
  assert.equal(files.has(oldAsset.objectKey), false);
  assert.equal(files.size, 8);

  const setStatus = (status: "suspended" | "restore") =>
    request(
      {
        method: "PATCH",
        url: `/api/v1/admin/users/${member.id}/status`,
        payload: { status },
      },
      staff.cookie,
    );
  const restricted = await setStatus("suspended");
  assert.equal(restricted.statusCode, 200, restricted.body);
  assert.deepEqual(restricted.json().data, { id: member.id, status: "suspended" });
  assert.deepEqual(await snapshot(), { status: "suspended", nextStep: "restricted" });
  assert.equal((await request({ url: `${onboarding}/media/${pictureId}` })).statusCode, 403);
  currentTime = new Date("2026-11-09T00:02:01.000Z");
  assert.equal((await snapshot()).status, "suspended");

  const restored = await setStatus("restore");
  assert.equal(restored.statusCode, 200, restored.body);
  assert.equal((await snapshot()).nextStep, "approved");
  assert.equal((await snapshot()).status, "active");
  assert.equal((await database.models.Review.findById(second).orFail()).status, "approved");

  assert.equal(await removeAccount(database, member.id, now()), true);
  assert.equal((await request({ url: onboarding })).statusCode, 401);
  await cleanMedia(services, app.log);
  assert.equal(files.size, 0);
  assert.equal(await database.models.Review.countDocuments({ profileId: member.id }), 0);
});
