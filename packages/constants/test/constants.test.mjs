import assert from "node:assert/strict";
import test from "node:test";
import { sharedConstants } from "../dist/index.js";

function assertDeepFrozen(value) {
  if (typeof value !== "object" || value === null) return;
  assert.equal(Object.isFrozen(value), true);
  for (const child of Object.values(value)) {
    assertDeepFrozen(child);
  }
}

test("sharedConstants is deeply frozen and maintains valid domain invariants", () => {
  assertDeepFrozen(sharedConstants);
  assert.equal(sharedConstants.app.name, "NearYou");
  assert.equal(sharedConstants.app.slug, "nearyou");
  assert.equal(sharedConstants.app.apiTitle, "NearYou API");
  assert.equal(sharedConstants.app.homeAriaLabel, "NearYou home");
  assert.equal(sharedConstants.app.staffHomeTooltip, "NearYou staff home");
  assert.ok(sharedConstants.profile.minAge < sharedConstants.profile.maxAge);
  assert.ok(sharedConstants.profile.interests.length > 0);
  assert.deepEqual(Object.keys(sharedConstants.profile.interestLabels), [
    ...sharedConstants.profile.interests,
  ]);
  for (const key of sharedConstants.profile.interests) {
    const label = sharedConstants.profile.interestLabels[key];
    assert.equal(typeof label, "string");
    assert.ok(label.length > 0);
  }
  assert.ok(sharedConstants.media.maxImageBytes > 0);
  assert.ok(sharedConstants.media.maxImageInputPixels > 0);
  assert.ok(sharedConstants.chat.maxChatMessageLength > 0);
});

test("sharedConstants excludes internal DB lifecycle states and server tuning", () => {
  assert.equal(sharedConstants.chat.connectionStates.includes("unopened"), false);
  assert.equal(sharedConstants.onboarding.profileStepSlugs.length, 4);
  assert.equal(sharedConstants.onboarding.profileStepSlugs.includes("review"), false);
  assert.equal("mediaStates" in sharedConstants.media, false);
  assert.equal("cleanupInterval" in sharedConstants.media, false);
  assert.equal("socketMaxPayloadBytes" in sharedConstants.chat, false);
  assert.equal("server" in sharedConstants, false);
});
