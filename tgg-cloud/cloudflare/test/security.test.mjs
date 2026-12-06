import test from "node:test";
import assert from "node:assert/strict";
import { safeFilename, parseAllowedEmails, decodeBase64Url } from "../src/security.mjs";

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
