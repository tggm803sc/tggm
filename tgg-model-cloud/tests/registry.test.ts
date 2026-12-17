import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { ModelRegistry } from "../src/registry/store.ts";

async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "tgg-registry-"));
  const models = path.join(dir, "local-models");
  const registry = new ModelRegistry({
    dataDir: dir,
    maxUploadBytes: 4 * 1024 * 1024,
    maxDatasetBytes: 1024 * 1024,
    modelDirs: [models],
  });
  await registry.init();
  return { dir, models, registry };
}

test("registers versions with sha-256 checksums, resolves refs and detects tampering", async () => {
  const { dir, registry } = await setup();
  try {
    const model = await registry.create({ name: "studio-grader", kind: "classification", title: "Studio Grader" });
    const version = await registry.addVersion(model.id, {
      data: Buffer.from("model-weights-v1"),
      filename: "grader.bin",
      version: "1.0.0",
      runtimeHint: "builtin-classifier",
    });
    assert.equal(version.status, "verified");
    assert.equal(version.sizeBytes, 16);
    assert.match(version.sha256, /^[a-f0-9]{64}$/);

    const resolved = registry.resolve("studio-grader");
    assert.equal(resolved.model.id, model.id);
    assert.equal(resolved.version.version, "1.0.0");

    const second = await registry.addVersion(model.id, {
      data: Buffer.from("model-weights-v2"),
      filename: "grader.bin",
      version: "1.0.1",
      runtimeHint: "builtin-classifier",
    });
    assert.notEqual(second.sha256, version.sha256);
    assert.equal(registry.resolve("studio-grader").version.version, "1.0.1");
    assert.equal(registry.resolve("studio-grader@1.0.0").version.version, "1.0.0");

    const verified = await registry.verify(model.id, version.version);
    assert.equal(verified.status, "verified");

    const blob = registry.blobAbsolute(version.blobPath);
    await writeFile(blob, "tampered");
    const corrupt = await registry.verify(model.id, version.version);
    assert.equal(corrupt.status, "corrupt");

    const stats = registry.stats();
    assert.equal(stats.models, 1);
    assert.equal(stats.versions, 2);
    assert.equal(stats.byKind.classification, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("rejects duplicate versions and unknown refs", async () => {
  const { dir, registry } = await setup();
  try {
    const model = await registry.create({ name: "grader", kind: "classification" });
    await registry.addVersion(model.id, { data: Buffer.from("a"), filename: "a.bin", version: "1.0.0" });
    await assert.rejects(
      () => registry.addVersion(model.id, { data: Buffer.from("b"), filename: "b.bin", version: "1.0.0" }),
      (error: any) => error.status === 409,
    );
    assert.throws(() => registry.resolve("does-not-exist"), (error: any) => error.status === 404);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("registers JSONL datasets, derives labels and exposes rows", async () => {
  const { dir, registry } = await setup();
  try {
    const content = [
      JSON.stringify({ text: "reset my password", label: "account" }),
      JSON.stringify({ text: "the editor crashes", label: "bug" }),
      JSON.stringify({ text: "invoice is wrong", label: "billing" }),
    ].join("\n");
    const dataset = await registry.createDataset({ name: "support-intents", format: "jsonl", content });
    assert.equal(dataset.rows, 3);
    assert.deepEqual(dataset.labels.sort(), ["account", "billing", "bug"]);
    const { rows } = await registry.readDataset(dataset.id, 2);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.label, "account");
    await assert.rejects(
      () => registry.createDataset({ name: "bad", format: "jsonl", content: "not json" }),
      (error: any) => error.status === 400,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("discovers local artifacts without registering or downloading them", async () => {
  const { dir, models, registry } = await setup();
  try {
    await mkdir(models, { recursive: true });
    await writeFile(path.join(models, "sample.gguf"), Buffer.alloc(2048));
    const found = await registry.discover();
    assert.equal(found.files.length, 1);
    assert.equal(found.files[0]?.filename, "sample.gguf");
    assert.equal(found.files[0]?.alreadyRegistered, false);
    assert.equal(registry.list().length, 0);
    await assert.rejects(() => registry.discover("/etc"), (error: any) => error.status === 400);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});


test("discovery verifies registration by content and ignores symlinks", async () => {
  const { dir, models, registry } = await setup();
  try {
    const model = await registry.create({ name: "local-model", kind: "text" });
    await registry.addVersion(model.id, {
      data: Buffer.from("weights-1"),
      filename: "original.gguf",
      version: "1.0.0",
    });

    await mkdir(models);
    await writeFile(path.join(models, "original.gguf"), "weights-2");
    await writeFile(path.join(models, "renamed.gguf"), "weights-1");
    await writeFile(path.join(dir, "outside.gguf"), "weights-1");
    await symlink(path.join(dir, "outside.gguf"), path.join(models, "linked.gguf"), "file");
    await symlink(dir, path.join(models, "outside"), "dir");

    const found = await registry.discover();
    assert.deepEqual(found.files.map((file) => [file.filename, file.alreadyRegistered, file.registrationCheck]), [
      ["original.gguf", false, "unmatched"],
      ["renamed.gguf", true, "matched"],
    ]);
    assert.equal(found.files[1]?.registeredModel, "local-model");
    assert.equal(found.files[1]?.registeredVersion, "1.0.0");
    await assert.rejects(
      () => registry.discover(path.join(models, "outside")),
      (error: any) => error.status === 400,
    );
    assert.equal(registry.list()[0]?.versions.length, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
