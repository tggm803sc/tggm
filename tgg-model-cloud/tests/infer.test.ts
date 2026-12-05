import assert from "node:assert/strict";
import { test } from "node:test";
import { makeHarness } from "./helpers.ts";
import { createModelCloudClient, ModelCloudError } from "../src/client/bridge.ts";

test("unified /v1/infer dispatches text.embed and text.classify and reports real readiness", async () => {
  const harness = await makeHarness();
  try {
    const embed = await harness.call("POST", "/v1/infer", {
      json: { capability: "text.embed", input: { input: ["the vault is sealed", "studio 808"] } },
    });
    assert.equal(embed.status, 200);
    assert.equal(embed.data.capability, "text.embed");
    assert.equal(embed.data.adapter, "builtin-embedding");
    assert.equal(embed.data.simulated, false);
    assert.equal(embed.data.output.embeddings.length, 2);
    assert.equal(embed.data.output.dimensions, 256);

    const dataset = await harness.call("POST", "/v1/registry/datasets", {
      json: {
        name: "infer-labels",
        format: "jsonl",
        content: '{"text":"the sealed vault","label":"vault"}\n{"text":"studio eight oh eight","label":"studio"}',
      },
    });
    const classify = await harness.call("POST", "/v1/infer", {
      json: {
        capability: "text.classify",
        input: { text: "the sealed vault", datasetId: dataset.data.dataset.id },
      },
    });
    assert.equal(classify.status, 200);
    assert.equal(classify.data.adapter, "builtin-classifier");
    assert.ok(["vault", "studio"].includes(classify.data.output.label));
    assert.equal(classify.data.output.trainingRows, 2);

    const readiness = await harness.call("GET", "/v1/infer/capabilities");
    assert.equal(readiness.status, 200);
    const byCapability = new Map(
      readiness.data.capabilities.map((entry: any) => [entry.capability, entry]),
    );
    assert.equal(byCapability.size, 7);
    assert.equal((byCapability.get("text.embed") as any).available, true);
    assert.ok(
      (byCapability.get("text.embed") as any).runtimes.some((runtime: any) => runtime.id === "builtin-embedding"),
    );
    assert.equal((byCapability.get("image.generate") as any).available, false);
    assert.deepEqual((byCapability.get("image.generate") as any).readyModels, []);
  } finally {
    await harness.cleanup();
  }
});

test("unified /v1/infer refuses unavailable capabilities without fabricating output", async () => {
  const harness = await makeHarness();
  try {
    const generate = await harness.call("POST", "/v1/infer", {
      json: { capability: "text.generate", input: { prompt: "hello" } },
    });
    assert.equal(generate.status, 503);
    assert.equal(generate.data.error.code, "awaiting_infrastructure");
    assert.equal(generate.data.error.details.simulatedFallbackAvailable, false);
    assert.ok(Array.isArray(generate.data.error.details.remediation));
    assert.ok(!("output" in generate.data), "a refused capability must not return output");

    const image = await harness.call("POST", "/v1/infer", {
      json: { capability: "image.generate", model: "paint", input: { prompt: "a city at night" } },
    });
    assert.equal(image.status, 503);
    assert.equal(image.data.error.code, "awaiting_infrastructure");

    const audio = await harness.call("POST", "/v1/infer", {
      json: { capability: "audio.transcribe", input: {} },
    });
    assert.equal(audio.status, 503);

    const unknown = await harness.call("POST", "/v1/infer", { json: { capability: "video.generate", input: {} } });
    assert.equal(unknown.status, 400);
    assert.equal(unknown.data.error.code, "bad_request");
  } finally {
    await harness.cleanup();
  }
});

test("the bridge client selects real versions, infers through the service and surfaces honest errors", async () => {
  const harness = await makeHarness();
  try {
    const client = createModelCloudClient({ baseUrl: harness.server.url, token: harness.token });

    const capabilities = await client.capabilities();
    assert.equal(capabilities.length, 7);
    assert.equal(await client.selectModel("text.embed"), null, "no version is registered yet");

    const model = await harness.call("POST", "/v1/registry/models", {
      json: { name: "bridge-embedder", kind: "embedding" },
    });
    await harness.call(
      "PUT",
      `/v1/registry/models/${model.data.model.id}/versions/1.0.0?filename=embedder.json&runtimeHint=builtin-embedding`,
      { body: new Uint8Array(Buffer.from('{"kind":"lexical"}')), headers: { "content-type": "application/octet-stream" } },
    );

    assert.equal(await client.selectModel("text.embed"), "bridge-embedder@1.0.0");
    const embedded = await client.embed("bridge contract", { model: "bridge-embedder@1.0.0" });
    assert.equal(embedded.adapter, "builtin-embedding");
    assert.equal(embedded.output.embeddings[0]?.length, 256);
    assert.equal(embedded.simulated, false);

    await assert.rejects(
      () => client.generateText("hello"),
      (error: unknown) =>
        error instanceof ModelCloudError &&
        error.status === 503 &&
        error.code === "awaiting_infrastructure" &&
        Array.isArray((error.details as any).remediation),
    );

    const unauthorized = createModelCloudClient({ baseUrl: harness.server.url, token: "not-a-real-token" });
    await assert.rejects(
      () => unauthorized.capabilities(),
      (error: unknown) => error instanceof ModelCloudError && error.status === 401 && error.code === "unauthorized",
    );
  } finally {
    await harness.cleanup();
  }
});
