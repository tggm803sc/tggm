import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { makeHarness } from "./helpers.ts";
import type { AppContext } from "../src/app.ts";

const ACTOR = { actor: "test-operator", role: "operator" };

async function seed(app: AppContext) {
  const embedder = await app.registry.create({ name: "embedder", kind: "embedding", title: "Embedder" });
  await app.registry.addVersion(embedder.id, {
    data: Buffer.from('{"v":1}'),
    filename: "embedder.json",
    version: "1.0.0",
    runtimeHint: "builtin-embedding",
  });
  await app.registry.addVersion(embedder.id, {
    data: Buffer.from('{"v":2}'),
    filename: "embedder.json",
    version: "1.0.1",
    runtimeHint: "builtin-embedding",
  });
  const unrouted = await app.registry.create({ name: "unrouted", kind: "text", title: "Unrouted" });
  await app.registry.addVersion(unrouted.id, {
    data: Buffer.from("weights"),
    filename: "model.bin",
    version: "1.0.0",
  });
  return { embedder, unrouted };
}

test("promotion requires a clean health report and records history", async () => {
  const harness = await makeHarness();
  try {
    await seed(harness.app);
    const first = await harness.app.deployments.promote("lab", "embedder@1.0.0", ACTOR);
    assert.equal(first.status, "active");
    assert.equal(first.health?.ok, true);
    const integrity = first.health?.checks.find((check) => check.id === "artifact-integrity");
    const runtime = first.health?.checks.find((check) => check.id === "runtime-ready");
    assert.equal(integrity?.ok, true);
    assert.equal(runtime?.ok, true);
    assert.equal(first.history.length, 1);

    const second = await harness.app.deployments.promote("lab", "embedder@1.0.1", ACTOR);
    assert.equal(second.status, "active");
    assert.equal(second.previous?.version, "1.0.0");

    const rolled = await harness.app.deployments.rollback("lab", ACTOR);
    assert.equal(rolled.status, "active");
    assert.equal(rolled.model?.version, "1.0.0");
    assert.equal(rolled.history.at(-1)?.action, "rollback");
  } finally {
    await harness.cleanup();
  }
});

test("a version with no local runtime stays pending-infrastructure instead of pretending to be live", async () => {
  const harness = await makeHarness();
  try {
    await seed(harness.app);
    const deployment = await harness.app.deployments.promote("staging", "unrouted@1.0.0", ACTOR);
    assert.equal(deployment.status, "pending-infrastructure");
    assert.equal(deployment.model, null);
    assert.equal(deployment.candidate?.modelName, "unrouted");
    assert.equal(deployment.health?.ok, false);
    const runtime = deployment.health?.checks.find((check) => check.id === "runtime-ready");
    assert.equal(runtime?.ok, false);
    assert.match(runtime?.detail ?? "", /runtime hint/i);

    const report = await harness.app.deployments.health("staging", ACTOR);
    assert.equal(report.ok, false);
    assert.equal(harness.app.deployments.get("staging").status, "pending-infrastructure");
  } finally {
    await harness.cleanup();
  }
});

test("deploy.promote workflows gate production on health", async () => {
  const harness = await makeHarness();
  try {
    await seed(harness.app);
    const good = await harness.app.jobs.create({
      workflow: "deploy.promote",
      input: { environment: "production", model: "embedder", version: "1.0.1" },
      actor: { actor: "test", role: "operator" },
    });
    const promoted = await harness.app.jobs.waitForCompletion(good.id, 8000);
    assert.equal(promoted.status, "completed");
    assert.equal(harness.app.deployments.get("production").status, "active");

    const bad = await harness.app.jobs.create({
      workflow: "deploy.promote",
      input: { environment: "production", model: "unrouted", version: "1.0.0" },
      actor: { actor: "test", role: "operator" },
    });
    const blocked = await harness.app.jobs.waitForCompletion(bad.id, 8000);
    assert.equal(blocked.status, "failed");
    assert.match(blocked.error ?? "", /pending-infrastructure|not active/i);
    const production = harness.app.deployments.get("production");
    assert.equal(production.model?.modelName, "embedder", "a failed promotion must not evict the active version");
    assert.equal(production.candidate?.modelName, "unrouted");
    assert.equal(production.status, "pending-infrastructure");
  } finally {
    await harness.cleanup();
  }
});

test("deleting a deployed model is refused", async () => {
  const harness = await makeHarness();
  try {
    await seed(harness.app);
    await harness.app.deployments.promote("lab", "embedder@1.0.0", ACTOR);
    const { embedder } = { embedder: harness.app.registry.findByName("embedder") };
    assert.ok(embedder);
    const response = await harness.call("DELETE", `/v1/registry/models/${embedder.id}`);
    assert.equal(response.status, 409);
    assert.equal(response.data.error.code, "conflict");
  } finally {
    await harness.cleanup();
  }
});

test("Ollama promotion and rollback require the mapped tag to be installed", async (t) => {
  let installed = ["namespace/unrelated:latest"];
  const ollama = createServer((request, response) => {
    assert.equal(request.url, "/api/tags");
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ models: installed.map((name) => ({ name })) }));
  });
  await new Promise<void>((resolve) => ollama.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => {
    ollama.close((error) => error ? reject(error) : resolve());
  }));
  const address = ollama.address();
  assert.ok(address && typeof address !== "string");
  const harness = await makeHarness({ ollamaUrl: `http://127.0.0.1:${address.port}` });
  t.after(harness.cleanup);

  await seed(harness.app);
  const model = await harness.app.registry.create({ name: "local-text", kind: "text" });
  const version = await harness.app.registry.addVersion(model.id, {
    data: Buffer.from("local model metadata"),
    filename: "model.json",
    version: "1.0.0",
    runtimeHint: "ollama",
    runtimeModel: "namespace/wanted",
  });
  const unmapped = await harness.app.runtimes.runtimeStatusFor({ ...version, runtimeModel: null });
  assert.equal(unmapped.ready, false);
  assert.match(unmapped.reason, /Set runtimeModel/);

  const blocked = await harness.app.deployments.promote("lab", "local-text@1.0.0", ACTOR);
  assert.equal(blocked.status, "pending-infrastructure");
  assert.equal(blocked.model, null);
  assert.match(blocked.health?.checks.find((check) => check.id === "runtime-ready")?.detail ?? "", /wanted.*not installed/);

  installed = ["namespace/wanted:latest"];
  const active = await harness.app.deployments.promote("lab", "local-text@1.0.0", ACTOR);
  assert.equal(active.status, "active", "a fresh probe recognizes Ollama's implicit latest tag");
  const [, replacement] = await Promise.all([
    harness.app.deployments.promote("lab", "local-text@1.0.0", ACTOR),
    harness.app.deployments.promote("lab", "embedder@1.0.0", ACTOR),
  ]);
  assert.equal(harness.app.deployments.get("lab").model?.modelName, "embedder");
  assert.equal(replacement.history.length, 4, "overlapping promotions preserve history in request order");
  assert.equal(replacement.previous?.modelName, "local-text", "different models may share a version number");

  installed = [];
  const rejected = await harness.call("POST", "/v1/deployments/lab/rollback");
  assert.equal(rejected.status, 409);
  assert.equal(rejected.data.error.details.health.ok, false);
  assert.equal(harness.app.deployments.get("lab").model?.modelName, "embedder");
  assert.equal(harness.app.deployments.get("lab").previous?.modelName, "local-text");
  assert.equal(harness.app.deployments.get("lab").status, "active");

  installed = ["namespace/wanted:latest"];
  const rolledBack = await harness.call("POST", "/v1/deployments/lab/rollback");
  assert.equal(rolledBack.status, 200);
  assert.equal(rolledBack.data.deployment.model.modelName, "local-text");
});
