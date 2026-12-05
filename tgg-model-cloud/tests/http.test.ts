import assert from "node:assert/strict";
import { test } from "node:test";
import { makeHarness } from "./helpers.ts";

test("health and meta are public; registry reads require a token", async () => {
  const harness = await makeHarness();
  try {
    const health = await harness.call("GET", "/healthz", { token: null });
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);

    const meta = await harness.call("GET", "/v1/meta", { token: null });
    assert.equal(meta.status, 200);
    assert.ok(meta.data.capabilities.includes("text.generate"));
    assert.equal(meta.data.simulatedOutputEnabled, false);

    const anonymous = await harness.call("GET", "/v1/registry/models", { token: null });
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.data.error.code, "unauthorized");

    const authorised = await harness.call("GET", "/v1/registry/models");
    assert.equal(authorised.status, 200);
    assert.deepEqual(authorised.data.models, []);
  } finally {
    await harness.cleanup();
  }
});

test("roles are enforced and recorded in the audit log without leaking tokens", async () => {
  const harness = await makeHarness();
  try {
    const viewer = await harness.app.auth.createToken("readonly", "viewer");
    const forbidden = await harness.call("POST", "/v1/registry/models", {
      token: viewer.token,
      json: { name: "blocked-model", kind: "text" },
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.data.error.code, "forbidden");

    const operator = await harness.app.auth.createToken("builder", "operator");
    const created = await harness.call("POST", "/v1/registry/models", {
      token: operator.token,
      json: { name: "allowed-model", kind: "embedding", title: "Allowed" },
    });
    assert.equal(created.status, 200);
    assert.equal(created.data.model.name, "allowed-model");

    const audit = await harness.call("GET", "/v1/audit?limit=50");
    assert.equal(audit.status, 200);
    const serialized = JSON.stringify(audit.data);
    assert.ok(!serialized.includes(harness.token), "bootstrap token must never appear in audit output");
    assert.ok(!serialized.includes(viewer.token), "minted token must never appear in audit output");
    assert.ok(audit.data.entries.some((entry: any) => entry.action === "http.denied"));
  } finally {
    await harness.cleanup();
  }
});

test("artifact upload, checksum verification, embeddings and honest unavailability over HTTP", async () => {
  const harness = await makeHarness();
  try {
    const model = await harness.call("POST", "/v1/registry/models", {
      json: { name: "lexical-embedder", kind: "embedding", title: "Lexical Embedder" },
    });
    assert.equal(model.status, 200);
    const modelId = model.data.model.id;

    const upload = await harness.call(
      "PUT",
      `/v1/registry/models/${modelId}/versions/1.0.0?filename=embedder.json&runtimeHint=builtin-embedding`,
      { body: new Uint8Array(Buffer.from('{"kind":"lexical"}')), headers: { "content-type": "application/octet-stream" } },
    );
    assert.equal(upload.status, 200);
    assert.equal(upload.data.version.status, "verified");
    assert.match(upload.data.version.sha256, /^[a-f0-9]{64}$/);

    const verify = await harness.call("POST", `/v1/registry/models/${modelId}/versions/1.0.0/verify`);
    assert.equal(verify.status, 200);
    assert.equal(verify.data.version.status, "verified");

    const embed = await harness.call("POST", "/v1/embeddings", {
      json: { input: ["the vault is sealed", "studio 808"], model: "lexical-embedder@1.0.0" },
    });
    assert.equal(embed.status, 200);
    assert.equal(embed.data.adapter, "builtin-embedding");
    assert.equal(embed.data.simulated, false);
    assert.equal(embed.data.output.embeddings.length, 2);
    assert.equal(embed.data.output.dimensions, 256);

    const generate = await harness.call("POST", "/v1/text/generate", { json: { prompt: "hello" } });
    assert.equal(generate.status, 503);
    assert.equal(generate.data.error.code, "awaiting_infrastructure");
    assert.equal(generate.data.error.details.simulatedFallbackAvailable, false);
    assert.ok(Array.isArray(generate.data.error.details.remediation));
    assert.ok(!("output" in generate.data), "an unavailable capability must not return generated text");

    const image = await harness.call("POST", "/v1/images/generate", { json: { prompt: "a city at night" } });
    assert.equal(image.status, 503);
    assert.equal(image.data.error.code, "awaiting_infrastructure");
  } finally {
    await harness.cleanup();
  }
});

test("artifacts and datasets download with authentication and checksum-preserving bytes", async () => {
  const harness = await makeHarness();
  try {
    const model = await harness.call("POST", "/v1/registry/models", { json: { name: "downloadable", kind: "embedding" } });
    const modelId = model.data.model.id;
    const payload = '{"download":"works"}';
    await harness.call("PUT", `/v1/registry/models/${modelId}/versions/1.0.0?filename=weights.gguf`, {
      body: new Uint8Array(Buffer.from(payload)),
      headers: { "content-type": "application/octet-stream" },
    });

    const anonymous = await fetch(`${harness.server.url}/v1/registry/models/${modelId}/versions/1.0.0/download`);
    assert.equal(anonymous.status, 401);

    const response = await fetch(`${harness.server.url}/v1/registry/models/${modelId}/versions/1.0.0/download`, {
      headers: { authorization: `Bearer ${harness.token}` },
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-disposition") ?? "", /weights\.gguf/);
    assert.equal(await response.text(), payload);

    const dataset = await harness.call("POST", "/v1/registry/datasets", {
      json: { name: "download-set", format: "jsonl", content: '{"text":"a","label":"one"}\n{"text":"b","label":"two"}' },
    });
    const datasetResponse = await fetch(`${harness.server.url}/v1/registry/datasets/${dataset.data.dataset.id}/download`, {
      headers: { authorization: `Bearer ${harness.token}` },
    });
    assert.equal(datasetResponse.status, 200);
    assert.match(await datasetResponse.text(), /"label":"one"/);
  } finally {
    await harness.cleanup();
  }
});

test("viewer tokens can read but not run inference", async () => {
  const harness = await makeHarness();
  try {
    const viewer = await harness.app.auth.createToken("dashboard-viewer", "viewer");
    const read = await harness.call("GET", "/v1/dashboard", { token: viewer.token });
    assert.equal(read.status, 200);
    const invoke = await harness.call("POST", "/v1/embeddings", { token: viewer.token, json: { input: ["hello"] } });
    assert.equal(invoke.status, 403);
  } finally {
    await harness.cleanup();
  }
});
