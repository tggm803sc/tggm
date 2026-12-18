import test from "node:test";
import assert from "node:assert/strict";
import { safeFilename, parseAllowedEmails, decodeBase64Url, fetchWithRetry } from "../src/security.mjs";

test("safeFilename strips path traversal and unsafe characters", () => {
  assert.equal(safeFilename("../../My Asset.glb"), "My_Asset.glb");
  assert.equal(safeFilename(".."), "artifact.bin");
  assert.equal(safeFilename(""), "artifact.bin");
});

test("safeFilename bounds length", () => {
  assert.equal(safeFilename("a".repeat(200)).length, 100);
});

test("parseAllowedEmails normalizes and drops empty values", () => {
  assert.deepEqual([...parseAllowedEmails(" Owner@Example.com, ,team@example.com ")], [
    "owner@example.com",
    "team@example.com"
  ]);
});

test("decodeBase64Url decodes URL-safe base64", () => {
  assert.equal(new TextDecoder().decode(decodeBase64Url("dGdnLWNsb3Vk")), "tgg-cloud");
});

test("fetchWithRetry recovers from a transient 503 without retrying indefinitely", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return calls === 1
      ? new Response("temporarily unavailable", { status: 503 })
      : new Response(JSON.stringify({ keys: [] }), { status: 200 });
  };
  try {
    const response = await fetchWithRetry("https://access.example/certs", {}, 3);
    assert.equal(response.status, 200);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchWithRetry does not retry permanent client errors", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response("unauthorized", { status: 401 });
  };
  try {
    const response = await fetchWithRetry("https://access.example/certs", {}, 3);
    assert.equal(response.status, 401);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchWithRetry recovers from a transient network exception", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) throw new TypeError("temporary network failure");
    return new Response("ok", { status: 200 });
  };
  try {
    const response = await fetchWithRetry("https://access.example/certs", {}, 3);
    assert.equal(response.status, 200);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
