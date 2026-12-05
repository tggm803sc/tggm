import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createApp } from "../src/app.ts";
import { HashedCentroidClassifier, cosineSimilarity, embedText } from "../src/runtimes/builtin.ts";
import { RuntimeUnavailableError } from "../src/runtimes/types.ts";

async function appFor(overrides: { enableSimulated?: boolean } = {}) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "tgg-runtime-"));
  const app = createApp({
    dataDir: dir,
    providerConfigPath: path.join(dir, "providers.json"),
    modelDirs: [path.join(dir, "local-models")],
    ollamaUrl: "http://127.0.0.1:9",
    logLevel: "error",
    enableSimulated: overrides.enableSimulated ?? false,
  });
  await app.init();
  return { app, dir };
}

test("builtin embeddings are deterministic, normalized and semantic for shared words", () => {
  const a = embedText("reset my password");
  const b = embedText("password reset");
  const c = embedText("invoice for last month");
  assert.equal(a.length, 256);
  assert.deepEqual(a, embedText("reset my password"));
  const magnitude = Math.sqrt(a.reduce((sum, value) => sum + value * value, 0));
  assert.ok(Math.abs(magnitude - 1) < 1e-9);
  assert.ok(cosineSimilarity(a, b) > cosineSimilarity(a, c));
});

test("hashed centroid classifier learns labels locally", () => {
  const classifier = new HashedCentroidClassifier().train([
    { text: "reset my password", label: "account" },
    { text: "cannot log in to my account", label: "account" },
    { text: "change my email address", label: "account" },
    { text: "the app crashes when I export", label: "bug" },
    { text: "export button throws an error", label: "bug" },
    { text: "screen goes blank on open", label: "bug" },
    { text: "invoice charged twice", label: "billing" },
    { text: "refund my last invoice", label: "billing" },
    { text: "update my credit card", label: "billing" },
  ]);
  assert.equal(classifier.predict("password reset link").label, "account");
  assert.equal(classifier.predict("export crashes with an error").label, "bug");
  assert.equal(classifier.predict("invoice refund please").label, "billing");
  assert.ok(classifier.predict("need a password reset").confidence > 0.4);
});

test("runtimes report awaiting-infrastructure and never fabricate text", async () => {
  const { app, dir } = await appFor();
  try {
    const descriptors = await app.runtimes.descriptors(true);
    const builtin = descriptors.find((entry) => entry.id === "builtin-embedding");
    const ollama = descriptors.find((entry) => entry.id === "ollama");
    const llamacpp = descriptors.find((entry) => entry.id === "llamacpp");
    assert.equal(builtin?.status, "available");
    assert.equal(ollama?.status, "awaiting-infrastructure");
    assert.equal(llamacpp?.status, "awaiting-infrastructure");
    assert.ok((ollama?.install?.steps.length ?? 0) > 0, "installation guidance should be offered");

    await assert.rejects(
      () => app.runtimes.generateText({ prompt: "hello" }),
      (error: unknown) => error instanceof RuntimeUnavailableError && error.capability === "text.generate",
    );

    const embedding = await app.runtimes.embed({ input: ["hello world"] });
    assert.equal(embedding.adapter, "builtin-embedding");
    assert.equal(embedding.simulated, false);
    assert.equal(embedding.dimensions, 256);
  } finally {
    await app.shutdown();
    await rm(dir, { recursive: true, force: true });
  }
});

test("simulated output only appears when explicitly enabled and is labelled", async () => {
  const { app, dir } = await appFor({ enableSimulated: true });
  try {
    const result = await app.runtimes.generateText({ prompt: "hello" });
    assert.equal(result.simulated, true);
    assert.equal(result.adapter, "echo-simulated");
    assert.match(result.text, /^\[SIMULATED\]/);
    assert.match(result.note ?? "", /explicitly enabled/i);
  } finally {
    await app.shutdown();
    await rm(dir, { recursive: true, force: true });
  }
});
