import assert from "node:assert/strict";
import test from "node:test";
import { accountStates, onboardingNextSteps, roles } from "@nearyou/constants";
import {
  accountHomePath,
  onboardingSnapshotRoute,
  parseAccountStatus,
  parseRole,
} from "../src/lib/account-routes.ts";

test("accountHomePath maps every role and account status to its dedicated route", () => {
  const expected: Record<(typeof roles)[number], Record<(typeof accountStates)[number], string>> = {
    member: {
      active: "/onboarding",
      changes_requested: "/onboarding",
      pending: "/review",
      approved: "/discover",
      suspended: "/suspended",
      banned: "/banned",
    },
    staff: {
      active: "/staff/profile-reviews",
      pending: "/suspended",
      changes_requested: "/suspended",
      approved: "/suspended",
      suspended: "/suspended",
      banned: "/banned",
    },
    admin: {
      active: "/staff/profile-reviews",
      pending: "/suspended",
      changes_requested: "/suspended",
      approved: "/suspended",
      suspended: "/suspended",
      banned: "/banned",
    },
  };

  for (const role of roles) {
    for (const status of accountStates) {
      assert.equal(accountHomePath(role, status), expected[role][status]);
    }
  }
});

test("onboardingSnapshotRoute maps every nextStep cleanly", () => {
  for (const nextStep of onboardingNextSteps) {
    if (nextStep === "approved") {
      assert.equal(onboardingSnapshotRoute({ status: "approved", nextStep }), "/discover");
    } else if (nextStep === "under-review") {
      assert.equal(onboardingSnapshotRoute({ status: "pending", nextStep }), "/review");
    } else if (nextStep === "restricted") {
      assert.equal(onboardingSnapshotRoute({ status: "suspended", nextStep }), "/suspended");
      assert.equal(onboardingSnapshotRoute({ status: "banned", nextStep }), "/banned");
    } else {
      assert.equal(onboardingSnapshotRoute({ status: "active", nextStep }), "/onboarding");
    }
  }
});

test("parseRole and parseAccountStatus reject legacy or unknown claims", () => {
  assert.equal(parseRole("member"), "member");
  assert.equal(parseRole("owner"), undefined);
  assert.equal(parseAccountStatus("suspended"), "suspended");
  assert.equal(parseAccountStatus("under_review"), undefined);
  assert.equal(parseAccountStatus("paused"), undefined);
  assert.equal(parseAccountStatus("deactivated"), undefined);
});
