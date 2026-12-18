import { existsSync } from "node:fs";
import path from "node:path";
import { badRequest } from "../core/errors.ts";
import { evaluateDataset } from "./evaluate.ts";
import type { WorkflowDefinition, WorkflowKind } from "./types.ts";

function text(input: Record<string, unknown>, key: string, required = true): string {
  const value = input[key];
  if (typeof value !== "string" || !value.trim()) {
    if (!required) return "";
    throw badRequest(`"${key}" is required`);
  }
  return value.trim();
}

function modeFor(kind: string | undefined, requested: string | undefined): "classify" | "embed" {
  if (requested === "classify" || requested === "embed") return requested;
  return kind === "classification" ? "classify" : "embed";
}

const verifyWorkflow: WorkflowDefinition = {
  kind: "registry.verify",
  description: "Recompute the SHA-256 digest of a registered artifact and mark it verified or corrupt.",
  validate(input) {
    return { model: text(input, "model"), version: text(input, "version") };
  },
  steps: [
    {
      id: "resolve",
      label: "Resolve model version",
      async run({ app }, previous) {
        const input = readInput(previous, "input");
        const resolved = app.registry.resolve(`${input.model}@${input.version}`);
        return { modelId: resolved.model.id, modelName: resolved.model.name, version: resolved.version.version };
      },
    },
    {
      id: "verify",
      label: "Recompute artifact checksum",
      async run({ app }, previous) {
        const resolved = previous.resolve as { modelId: string; version: string };
        const record = await app.registry.verify(resolved.modelId, resolved.version);
        if (record.status !== "verified") {
          throw new Error(`Artifact verification failed: status is ${record.status}`);
        }
        return { status: record.status, sha256: record.sha256, sizeBytes: record.sizeBytes };
      },
    },
  ],
};

const importWorkflow: WorkflowDefinition = {
  kind: "registry.import",
  description: "Adopt a model file that already exists on local disk. Never downloads weights.",
  validate(input) {
    return {
      model: text(input, "model"),
      path: text(input, "path"),
      version: text(input, "version", false) || undefined,
      runtimeHint: text(input, "runtimeHint", false) || undefined,
      runtimeModel: text(input, "runtimeModel", false) || undefined,
      notes: text(input, "notes", false) || undefined,
    };
  },
  steps: [
    {
      id: "inspect",
      label: "Inspect local artifact",
      async run({ app, input }) {
        const model = app.registry.get(String(input.model)) ?? app.registry.findByName(String(input.model));
        if (!model) throw badRequest(`Model "${String(input.model)}" is not registered. Create the model record first.`);
        const target = String(input.path);
        if (!existsSync(target)) throw badRequest(`Local artifact not found: ${target}`);
        const inside = app.config.modelDirs.some((root) => {
          const relative = path.relative(root, path.resolve(target));
          return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
        });
        if (!inside) throw badRequest("Artifact path must be inside a configured TGG_MODEL_DIRS root");
        return { modelId: model.id, modelName: model.name, path: path.resolve(target) };
      },
    },
    {
      id: "import",
      label: "Copy into the content-addressed registry",
      async run({ app, input }, previous) {
        const inspected = previous.inspect as { modelId: string };
        return app.registry.importFromPath(inspected.modelId, {
          path: String(input.path),
          version: input.version ? String(input.version) : undefined,
          runtimeHint: (input.runtimeHint as never) ?? null,
          runtimeModel: input.runtimeModel ? String(input.runtimeModel) : null,
          notes: input.notes ? String(input.notes) : undefined,
        });
      },
    },
    {
      id: "verify",
      label: "Verify imported checksum",
      async run({ app }, previous) {
        const imported = previous.import as { version: string };
        const inspected = previous.inspect as { modelId: string };
        const version = await app.registry.verify(inspected.modelId, imported.version);
        if (version.status !== "verified") throw new Error(`Imported artifact is ${version.status}`);
        return { version: version.version, status: version.status, sha256: version.sha256 };
      },
    },
  ],
};

const evaluateWorkflow: WorkflowDefinition = {
  kind: "model.evaluate",
  description: "Run the built-in local evaluation over a registered labeled dataset and store version metrics.",
  validate(input) {
    return {
      model: text(input, "model", false) || undefined,
      version: text(input, "version", false) || undefined,
      datasetId: text(input, "datasetId"),
      mode: text(input, "mode", false) || undefined,
    };
  },
  steps: [
    {
      id: "load",
      label: "Load model and dataset",
      async run({ app, input }) {
        const dataset = app.registry.getDataset(String(input.datasetId));
        if (!dataset) throw badRequest(`Dataset ${String(input.datasetId)} is not registered`);
        if (input.model) {
          const ref = input.version ? `${input.model}@${input.version}` : String(input.model);
          const resolved = app.registry.resolve(ref);
          return {
            modelId: resolved.model.id,
            modelName: resolved.model.name,
            version: resolved.version.version,
            kind: resolved.model.kind,
            datasetId: dataset.id,
            datasetName: dataset.name,
          };
        }
        return { datasetId: dataset.id, datasetName: dataset.name, kind: "other" };
      },
    },
    {
      id: "evaluate",
      label: "Evaluate locally",
      async run({ app, input }, previous) {
        const loaded = previous.load as { kind: string; datasetId: string };
        return evaluateDataset(app.registry, {
          datasetId: loaded.datasetId,
          mode: modeFor(loaded.kind, input.mode ? String(input.mode) : undefined),
        });
      },
    },
    {
      id: "record",
      label: "Store metrics on the version",
      async run({ app }, previous) {
        const loaded = previous.load as { modelId?: string; version?: string };
        const evaluation = previous.evaluate as { metrics: Record<string, number> };
        if (loaded.modelId && loaded.version) {
          await app.registry.recordMetrics(loaded.modelId, loaded.version, {
            ...evaluation.metrics,
            lastEvaluatedAt: Date.now(),
          });
        }
        return { recorded: Boolean(loaded.modelId), metrics: evaluation.metrics };
      },
    },
  ],
};

const compareWorkflow: WorkflowDefinition = {
  kind: "model.compare",
  description: "Evaluate two registered versions on the same dataset and report the delta.",
  validate(input) {
    return {
      modelA: text(input, "modelA"),
      modelB: text(input, "modelB"),
      datasetId: text(input, "datasetId"),
      mode: text(input, "mode", false) || undefined,
    };
  },
  steps: [
    {
      id: "load",
      label: "Resolve both versions",
      async run({ app, input }) {
        const a = app.registry.resolve(String(input.modelA));
        const b = app.registry.resolve(String(input.modelB));
        const dataset = app.registry.getDataset(String(input.datasetId));
        if (!dataset) throw badRequest(`Dataset ${String(input.datasetId)} is not registered`);
        return {
          a: { label: `${a.model.name}@${a.version.version}`, kind: a.model.kind },
          b: { label: `${b.model.name}@${b.version.version}`, kind: b.model.kind },
          datasetId: dataset.id,
        };
      },
    },
    {
      id: "evaluateA",
      label: "Evaluate first version",
      async run({ app, input }, previous) {
        const loaded = previous.load as { a: { kind: string } };
        return evaluateDataset(app.registry, {
          datasetId: String(input.datasetId),
          mode: modeFor(loaded.a.kind, input.mode ? String(input.mode) : undefined),
        });
      },
    },
    {
      id: "evaluateB",
      label: "Evaluate second version",
      async run({ app, input }, previous) {
        const loaded = previous.load as { b: { kind: string } };
        return evaluateDataset(app.registry, {
          datasetId: String(input.datasetId),
          mode: modeFor(loaded.b.kind, input.mode ? String(input.mode) : undefined),
        });
      },
    },
    {
      id: "compare",
      label: "Summarize the delta",
      async run(_context, previous) {
        const a = previous.evaluateA as { metrics: Record<string, number>; mode: string };
        const b = previous.evaluateB as { metrics: Record<string, number>; mode: string };
        const metric = a.mode === "classify" ? "accuracy" : "separation";
        const delta = Number(((a.metrics[metric] ?? 0) - (b.metrics[metric] ?? 0)).toFixed(4));
        return {
          metric,
          a: a.metrics[metric] ?? 0,
          b: b.metrics[metric] ?? 0,
          delta,
          winner: delta === 0 ? "tie" : delta > 0 ? "modelA" : "modelB",
          note: "Both versions were evaluated on the same dataset split with built-in local methods.",
        };
      },
    },
  ],
};

const deployWorkflow: WorkflowDefinition = {
  kind: "deploy.promote",
  description: "Promote a verified version to an environment after integrity and runtime health probes.",
  validate(input) {
    return {
      environment: text(input, "environment"),
      model: text(input, "model"),
      version: text(input, "version", false) || undefined,
    };
  },
  steps: [
    {
      id: "resolve",
      label: "Resolve deployment target",
      async run({ app, input }) {
        const ref = input.version ? `${input.model}@${input.version}` : String(input.model);
        const { model, version } = app.registry.resolve(ref);
        return { ref, modelName: model.name, version: version.version, environment: String(input.environment) };
      },
    },
    {
      id: "promote",
      label: "Run health probes and promote",
      async run({ app, actor }, previous) {
        const resolved = previous.resolve as { ref: string; environment: string };
        const deployment = await app.deployments.promote(resolved.environment, resolved.ref, {
          actor: actor.actor,
          role: actor.role,
        });
        return { status: deployment.status, health: deployment.health, model: deployment.model, environment: deployment.environment };
      },
    },
    {
      id: "assert",
      label: "Confirm the environment is healthy",
      async run(_context, previous) {
        const promoted = previous.promote as { status: string; health: { ok: boolean; checks: Array<{ id: string; ok: boolean; detail: string }> } | null };
        if (!promoted.health?.ok) {
          const failed = promoted.health?.checks.filter((check) => !check.ok).map((check) => `${check.id}: ${check.detail}`).join("; ");
          throw new Error(`Deployment is ${promoted.status}, not active. ${failed ?? ""}`.trim());
        }
        return { status: promoted.status, active: true };
      },
    },
  ],
};

export const WORKFLOWS: Record<WorkflowKind, WorkflowDefinition> = {
  "registry.verify": verifyWorkflow,
  "registry.import": importWorkflow,
  "model.evaluate": evaluateWorkflow,
  "model.compare": compareWorkflow,
  "deploy.promote": deployWorkflow,
};

export const WORKFLOW_LIST = Object.values(WORKFLOWS).map((workflow) => ({
  kind: workflow.kind,
  description: workflow.description,
  steps: workflow.steps.map((step) => ({ id: step.id, label: step.label })),
}));

function readInput(previous: Record<string, unknown>, key: string): Record<string, string> {
  const value = previous[key];
  if (!value || typeof value !== "object") throw new Error("Job input missing");
  return value as Record<string, string>;
}
