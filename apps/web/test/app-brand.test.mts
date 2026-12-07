import assert from "node:assert/strict";
import test from "node:test";
import { appConstants } from "@nearyou/constants";
import { membershipChanged } from "../src/lib/member-api.ts";

test("web client identifiers derive from centralized appConstants", () => {
  assert.equal(appConstants.name, "NearYou");
  assert.equal(membershipChanged, `${appConstants.slug}:membership-changed`);
});
