import assert from "node:assert/strict";
import test from "node:test";
import { sharedConstants } from "@nearyou/constants";
import Fastify from "fastify";
import { constantsPlugin } from "../src/plugins/constants.plugin.js";

test("constantsPlugin composes shared domain constants with server-only settings", async () => {
  const app = Fastify();
  await app.register(constantsPlugin);

  assert.equal(app.constants.app, sharedConstants.app);
  assert.equal(app.constants.app.name, "NearYou");
  assert.equal(app.constants.app.apiTitle, "NearYou API");
  assert.equal(app.constants.account, sharedConstants.account);
  assert.equal(app.constants.profile, sharedConstants.profile);
  assert.deepEqual(Object.keys(app.constants.profile.interestLabels), [
    ...app.constants.profile.interests,
  ]);
  assert.equal(app.constants.onboarding, sharedConstants.onboarding);
  assert.equal(app.constants.chat.connectionStates[0], "unopened");
  assert.deepEqual(
    app.constants.chat.connectionStates.slice(1),
    sharedConstants.chat.connectionStates,
  );
  assert.ok(app.constants.media.mediaStates.includes("ready"));
  assert.ok(app.constants.media.mediaStates.includes("delete_pending"));
  assert.deepEqual(app.constants.account.staffStates, ["suspended", "banned"]);
  assert.deepEqual(app.constants.account.accountStates, [
    "active",
    "pending",
    "changes_requested",
    "approved",
    "suspended",
    "banned",
  ]);
  assert.deepEqual(app.constants.media.uploadMemberStates, [
    "active",
    "changes_requested",
    "approved",
  ]);
  assert.equal(app.constants.server.readinessTimeoutMs, 2_000);

  await app.close();
});
