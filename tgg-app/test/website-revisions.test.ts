import test from "node:test";
import assert from "node:assert/strict";
import { parseWebsiteDocument } from "../src/lib/websites/project.ts";

const snapshot = {
  name: "Living City",
  slug: "living-city",
  accent: "#c7ff00",
  background: "#080d14",
  sections: [{ id: "hero", kind: "hero", title: "A City", body: "A story", action: "Enter" }],
};

test("revision snapshots remain valid immutable website documents", () => {
  const result = parseWebsiteDocument(snapshot);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.value, snapshot);
});

test("restore snapshots reject corrupt or unsafe historical documents", () => {
  assert.deepEqual(parseWebsiteDocument({ ...snapshot, slug: "../outside" }), {
    ok: false,
    error: "invalid_slug",
  });
  assert.deepEqual(parseWebsiteDocument({ ...snapshot, background: "url(javascript:alert(1))" }), {
    ok: false,
    error: "invalid_theme",
  });
});

test("versioned exports can be restored from their project envelope", () => {
  assert.equal(parseWebsiteDocument({ schema: "tgg.website-project.v1", project: snapshot }).ok, true);
});
