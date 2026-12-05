import assert from "node:assert/strict";
import path from "node:path";
import { writeFile } from "node:fs/promises";
import { test } from "node:test";
import { nowIso } from "../src/core/fsx.ts";
import type { AppContext } from "../src/app.ts";
import { makeHarness } from "./helpers.ts";

const DATASET = [
  { text: "reset my password", label: "account" },
  { text: "cannot log in", label: "account" },
  { text: "update my email address", label: "account" },
  { text: "the editor crashes on export", label: "bug" },
  { text: "export button throws an error", label: "bug" },
  { text: "screen goes blank", label: "bug" },
  { text: "invoice charged twice", label: "billing" },
  { text: "refund my invoice", label: "billing" },
  { text: "update my credit card", label: "billing" },
  { text: "password reset email never arrived", label: "account" },
  { text: "app freezes when opening a file", label: "bug" },
  { text: "wrong amount on the invoice", label: "billing" },
];

async function seed(app: AppContext) {
  const model = await app.registry.create({ name: "grader", kind: "classification", title: "Grader" });
  await app.registry.addVersion(model.id, {
    data: Buffer.from("{}"),
    filename: "grader.json",
    version: "1.0.0",
    runtimeHint: "builtin-classifier",
  });
  const dataset = await app.registry.createDataset({
    name: "support-intents",
    format: "jsonl",
    content: DATASET.map((row) => JSON.stringify(row)).join("\n"),
  });
  return { model, dataset };
}

test("durable workflows complete, persist steps and store evaluation metrics", async () => {
  const harness = await makeHarness();
  try {
    const { model } = await seed(harness.app);

    const created = await harness.call("POST", "/v1/jobs", {
      json: { workflow: "registry.verify", input: { model: "grader", version: "1.0.0" } },
    });
    assert.equal(created.status, 200);
    const completed = await harness.app.jobs.waitForCompletion(created.data.job.id, 8000);
    assert.equal(completed.status, "completed");
    assert.equal(completed.progress, 1);
    assert.ok(completed.steps.every((step) => step.status === "completed"));
    assert.equal((completed.steps[0]?.result as any)?.modelName, "grader");

    const evaluate = await harness.call("POST", "/v1/jobs", {
      json: { workflow: "model.evaluate", input: { datasetId: (await harness.app.registry.listDatasets())[0]?.id, model: "grader@1.0.0", mode: "classify" } },
    });
    const evaluated = await harness.app.jobs.waitForCompletion(evaluate.data.job.id, 8000);
    assert.equal(evaluated.status, "completed");
    const metrics = (evaluated.result as any)?.steps?.evaluate?.metrics;
    assert.ok(metrics.accuracy >= 0.5, `expected a sane accuracy, received ${metrics?.accuracy}`);
    assert.equal((evaluated.result as any)?.steps?.record?.recorded, true);
    const stored = harness.app.registry.getVersion(model.id, "1.0.0");
    assert.ok((stored?.record.metrics?.accuracy ?? 0) >= 0.5);

    const logs = await harness.call("GET", `/v1/jobs/${completed.id}/logs`);
    assert.ok(logs.data.logs.length > 0);
  } finally {
    await harness.cleanup();
  }
});

test("a job that was running when the process stopped resumes from its checkpoint", async () => {
  const harness = await makeHarness();
  try {
    const { model } = await seed(harness.app);
    const jobId = "job_recovery_checkpoint";
    const record = {
      id: jobId,
      workflow: "registry.verify",
      input: { model: "grader", version: "1.0.0" },
      status: "running",
      progress: 0.5,
      steps: [
        {
          id: "resolve",
          label: "Resolve model version",
          status: "completed",
          attempts: 1,
          finishedAt: nowIso(),
          result: { modelId: model.id, modelName: "grader", version: "1.0.0" },
        },
        { id: "verify", label: "Recompute artifact checksum", status: "running", attempts: 1 },
      ],
      createdAt: nowIso(),
      updatedAt: nowIso(),
      startedAt: nowIso(),
      requestedBy: { actor: "crash-simulator", role: "admin" },
      resumeCount: 0,
    };
    await writeFile(path.join(harness.dir, "jobs", `${jobId}.json`), JSON.stringify(record, null, 2));

    const recovered = await harness.app.jobs.recover();
    assert.ok(recovered.some((job) => job.id === jobId), "the interrupted job should be requeued");

    const resumed = await harness.app.jobs.waitForCompletion(jobId, 8000);
    assert.equal(resumed.status, "completed");
    assert.equal(resumed.progress, 1);
    assert.ok(resumed.resumeCount >= 1);
    assert.equal(resumed.steps[0]?.attempts, 1, "completed steps are not re-executed");
    assert.equal(resumed.steps[1]?.status, "completed");
    assert.equal((resumed.steps[1]?.result as any)?.status, "verified");
  } finally {
    await harness.cleanup();
  }
});

test("failing workflows record the failure instead of retrying forever", async () => {
  const harness = await makeHarness();
  try {
    await seed(harness.app);
    const created = await harness.call("POST", "/v1/jobs", {
      json: { workflow: "registry.verify", input: { model: "grader", version: "9.9.9" } },
    });
    const failed = await harness.app.jobs.waitForCompletion(created.data.job.id, 8000);
    assert.equal(failed.status, "failed");
    assert.match(failed.error ?? "", /not found/i);
    assert.equal(failed.progress, 0);
    const cancel = await harness.call("POST", `/v1/jobs/${failed.id}/cancel`);
    assert.equal(cancel.status, 409);
  } finally {
    await harness.cleanup();
  }
});

test("unknown workflows and malformed input are rejected at creation", async () => {
  const harness = await makeHarness();
  try {
    const unknown = await harness.call("POST", "/v1/jobs", { json: { workflow: "model.doEverything", input: {} } });
    assert.equal(unknown.status, 400);
    const malformed = await harness.call("POST", "/v1/jobs", { json: { workflow: "registry.verify", input: {} } });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.data.error.code, "bad_request");
  } finally {
    await harness.cleanup();
  }
});
