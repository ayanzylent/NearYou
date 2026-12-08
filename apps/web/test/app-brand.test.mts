import assert from "node:assert/strict";
import test from "node:test";
import { appConstants } from "@nearyou/constants";
import manifest from "../src/app/manifest.ts";
import { membershipChanged } from "../src/lib/member-api.ts";

test("web client identifiers derive from centralized appConstants", () => {
  assert.equal(appConstants.name, "NearYou");
  assert.equal(membershipChanged, `${appConstants.slug}:membership-changed`);
});

test("web manifest derives brand metadata and registers app icons", () => {
  const data = manifest();
  assert.equal(data.short_name, appConstants.name);
  assert.equal(data.name, `${appConstants.name} — ${appConstants.tagline}`);
  assert.equal(data.description, appConstants.description);
  assert.equal(data.start_url, "/");
  assert.equal(data.theme_color, "#c6005c");
  assert.deepEqual(data.icons, [
    { src: "/favicon.ico", sizes: "any", type: "image/x-icon" },
    { src: "/apple-icon", sizes: "180x180", type: "image/png" },
  ]);
});
