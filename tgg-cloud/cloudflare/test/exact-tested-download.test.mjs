import test from "node:test";
import assert from "node:assert/strict";
import { resolveExactTestedDownload } from "../src/index.mjs";

const build = "ab".repeat(20), hash = "cd".repeat(32), bytes = 4127;
const id = "1d4f6da3-6549-4211-9a99-5bcc812b76e5", file = "fixture-test.bin";
const path = "/v1/artifacts/" + id + "/" + file;
const receipt = {schema: "tgg.qa.artifact-test-receipt.v1", receiptId: "qa-123-attempt1",
  status: "PASS", buildRevision: build, artifactSha256: hash, artifactBytes: bytes};
function head(override = {}, status = 200) {
  const headers = new Headers({"x-tgg-build-sha": build, "x-tgg-sha256": hash,
    "content-length": String(bytes), "cache-control": "private, no-store",
    "content-disposition": 'attachment; filename="' + file + '"'});
  for (const [name, value] of Object.entries(override)) {
    if (value === null) headers.delete(name);
    else headers.set(name, value);
  }
  return {requestMethod: "HEAD", requestPath: path, response: new Response(null, {status, headers})};
}
function run(overrides = {}) {
  return resolveExactTestedDownload({buildRevision: build, downloadPath: path,
    trustedPassingReceipt: receipt, authenticatedHead: head(), ...overrides});
}
function denied(options, error) {
  assert.deepEqual(run(options), {ok: false, error});
}
test("trusted passing receipt and exact authenticated HEAD release only the relative path", () => {
  assert.deepEqual(run(), {ok: true, receiptId: receipt.receiptId, buildRevision: build,
    artifactId: id, sha256: hash, bytes, downloadPath: path});
});
test("missing, nonpassing, malformed or browser-only receipts cannot release anything", () => {
  for (const value of [undefined, {...receipt, status: "FAIL"}, {...receipt, artifactSha256: hash.toUpperCase()},
    {...receipt, artifactBytes: String(bytes)}, {...receipt, receiptId: "bad/id"},
    {...receipt, schema: "tgg.studio.preview-identity.v1"}]) {
    denied({trustedPassingReceipt: value}, "passing_test_receipt_required");
  }
  denied({trustedPassingReceipt: {...receipt, buildRevision: "e".repeat(40)}}, "tested_build_mismatch");
  denied({buildRevision: "abc"}, "invalid_build_revision");
});
test("mismatched or absent HEAD proof never releases a link", () => {
  for (const headers of [{"x-tgg-build-sha": null}, {"x-tgg-build-sha": "f".repeat(40)},
    {"x-tgg-sha256": "e".repeat(64)}, {"content-length": String(bytes + 1)}, {"content-length": "0"+bytes}]) {
    denied({authenticatedHead: head(headers)}, "tested_artifact_mismatch");
  }
  denied({authenticatedHead: head({}, 401)}, "authenticated_head_required");
  denied({authenticatedHead: {...head(), requestMethod: "GET"}}, "authenticated_head_required");
  denied({authenticatedHead: {...head(), requestPath: path + "x"}}, "authenticated_head_required");
  denied({authenticatedHead: {...head(), response: {status: 200, body: null, redirected: true}}}, "authenticated_head_required");
  denied({authenticatedHead: head({"cache-control": "public, private, no-store"})}, "private_artifact_metadata_required");
  denied({authenticatedHead: head({"content-disposition": null})}, "private_artifact_metadata_required");
});
test("only canonical relative artifact paths are accepted", () => {
  for (const downloadPath of ["https://tgg.example.test" + path, path + "?query=x", path + "#frag",
    path.replace(file, "%66ixture-test.bin"), path.replace(file, ".."), "//host.test" + path,
    path.replace(id, id.toUpperCase()), path.replace(id, "invalid")]) {
    denied({downloadPath}, "invalid_download_path");
  }
});
