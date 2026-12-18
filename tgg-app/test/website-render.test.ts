import test from "node:test";
import assert from "node:assert/strict";
import { renderWebsiteHtml } from "../src/lib/websites/render.ts";

const project = {
  name: "Living City <script>alert(1)</script>",
  slug: "living-city",
  accent: "#c7ff00",
  background: "#080d14",
  sections: [{ id: "hero", kind: "hero" as const, title: "<img src=x onerror=alert(1)>", body: "A & B", action: "Enter" }],
};

test("website export escapes user content and emits responsive standalone HTML", () => {
  const html = renderWebsiteHtml(project);
  assert.match(html, /name="viewport"/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /#c7ff00/);
});

test("website export falls back from invalid theme values", () => {
  const html = renderWebsiteHtml({ ...project, accent: "red;body{display:none}", background: "url(javascript:alert(1))" });
  assert.match(html, /background:#080d14/);
  assert.match(html, /color:#c7ff00/);
});
