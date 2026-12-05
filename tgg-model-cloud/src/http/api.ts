import path from "node:path";
import { promises as fs } from "node:fs";
import { removeIfExists, statOrNull } from "../core/fsx.ts";
import { badRequest, conflict, HttpError, notFound } from "../core/errors.ts";
import { CAPABILITIES, MODEL_FORMATS, MODEL_KINDS, RUNTIME_HINTS } from "../registry/types.ts";
import type { Capability } from "../registry/types.ts";
import { ENVIRONMENTS } from "../deployment/service.ts";
import { INTEGRATION_APPS, isIntegrationApp } from "../integrations/contracts.ts";
import { WORKFLOW_LIST } from "../jobs/workflows.ts";
import { evaluateDataset } from "../jobs/evaluate.ts";
import { scanForSecrets } from "../core/redact.ts";
import { nowIso } from "../core/fsx.ts";
import type { Router, RequestContext } from "./router.ts";
import { sendFileDownload } from "./io.ts";
import { API_VERSION, SERVICE_NAME, SERVICE_VERSION } from "../app.ts";
import { loadProviderConfig } from "../runtimes/external.ts";

const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;
const loginFailures = new Map<string, { count: number; resetAt: number }>();

export function registerRoutes(router: Router): void {
  router.add("GET", "/healthz", health, "public");
  router.add("GET", "/v1/meta", meta, "public");

  router.add("POST", "/v1/auth/login", login, "public");
  router.add("GET", "/v1/auth/me", me, "authenticated");
  router.add("GET", "/v1/auth/tokens", listTokens, "admin");
  router.add("POST", "/v1/auth/tokens", createToken, "admin");
  router.add("DELETE", "/v1/auth/tokens/:id", revokeToken, "admin");

  router.add("GET", "/v1/dashboard", dashboard, "viewer");

  router.add("GET", "/v1/registry/models", listModels, "viewer");
  router.add("POST", "/v1/registry/models", createModel, "operator");
  router.add("GET", "/v1/registry/models/:id", getModel, "viewer");
  router.add("DELETE", "/v1/registry/models/:id", deleteModel, "admin");
  router.add("PUT", "/v1/registry/models/:id/versions/:version", uploadVersion, "operator");
  router.add("POST", "/v1/registry/models/:id/versions/import", importVersion, "operator");
  router.add("POST", "/v1/registry/models/:id/versions/:version/verify", verifyVersion, "operator");
  router.add("GET", "/v1/registry/models/:id/versions/:version/download", downloadVersion, "viewer");
  router.add("DELETE", "/v1/registry/models/:id/versions/:version", deleteVersion, "admin");
  router.add("GET", "/v1/registry/datasets", listDatasets, "viewer");
  router.add("POST", "/v1/registry/datasets", createDataset, "operator");
  router.add("POST", "/v1/registry/datasets/upload", uploadDataset, "operator");
  router.add("GET", "/v1/registry/datasets/:id/rows", datasetRows, "viewer");
  router.add("GET", "/v1/registry/datasets/:id/download", downloadDataset, "viewer");
  router.add("DELETE", "/v1/registry/datasets/:id", deleteDataset, "admin");
  router.add("GET", "/v1/registry/discover", discover, "viewer");
  router.add("GET", "/v1/registry/stats", registryStats, "viewer");

  router.add("GET", "/v1/runtimes", listRuntimes, "viewer");
  router.add("GET", "/v1/runtimes/smoke", smoke, "operator");
  router.add("POST", "/v1/runtimes/:id/probe", probeRuntime, "operator");

  router.add("POST", "/v1/text/generate", generateText, "operator");
  router.add("POST", "/v1/embeddings", embed, "operator");
  router.add("POST", "/v1/classify", classify, "operator");
  router.add("POST", "/v1/infer", infer, "operator");
  router.add("GET", "/v1/infer/capabilities", inferenceCapabilities, "viewer");
  router.add("POST", "/v1/eval", runEval, "operator");
  router.add("POST", "/v1/images/generate", imagesUnsupported, "operator");
  router.add("POST", "/v1/audio/transcribe", audioUnsupported, "operator");
  router.add("POST", "/v1/audio/synthesize", audioUnsupported, "operator");

  router.add("GET", "/v1/jobs", listJobs, "viewer");
  router.add("POST", "/v1/jobs", createJob, "operator");
  router.add("GET", "/v1/jobs/:id", getJob, "viewer");
  router.add("POST", "/v1/jobs/:id/cancel", cancelJob, "operator");
  router.add("GET", "/v1/jobs/:id/logs", jobLogs, "viewer");

  router.add("GET", "/v1/deployments", listDeployments, "viewer");
  router.add("POST", "/v1/deployments/:environment/promote", promoteDeployment, "operator");
  router.add("POST", "/v1/deployments/:environment/rollback", rollbackDeployment, "operator");
  router.add("GET", "/v1/deployments/:environment/health", deploymentHealth, "viewer");

  router.add("GET", "/v1/integrations", listIntegrations, "viewer");
  router.add("GET", "/v1/integrations/public-key", publicKey, "public");
  router.add("GET", "/v1/integrations/:app", getIntegration, "viewer");
  router.add("POST", "/v1/integrations/:app/handshake", handshake, "operator");
  router.add("POST", "/v1/integrations/:app/verify", verifyHandshake, "operator");

  router.add("GET", "/v1/audit", auditHistory, "admin");
  router.add("GET", "/v1/security", securitySummary, "admin");
  router.add("POST", "/v1/security/scan", securityScan, "admin");
  router.add("GET", "/v1/logs", serviceLogs, "admin");
}

async function health(): Promise<unknown> {
  return {
    ok: true,
    service: SERVICE_NAME,
    version: SERVICE_VERSION,
    apiVersion: API_VERSION,
    time: nowIso(),
  };
}

async function meta(context: RequestContext): Promise<unknown> {
  const { config } = context.app;
  return {
    service: SERVICE_NAME,
    version: SERVICE_VERSION,
    apiVersion: API_VERSION,
    capabilities: CAPABILITIES,
    modelKinds: MODEL_KINDS,
    modelFormats: MODEL_FORMATS,
    runtimeHints: RUNTIME_HINTS,
    workflows: WORKFLOW_LIST,
    environments: ENVIRONMENTS,
    integrations: INTEGRATION_APPS,
    authRequired: config.authRequired,
    simulatedOutputEnabled: config.enableSimulated,
    limits: { maxUploadBytes: config.maxUploadBytes, maxDatasetBytes: config.maxDatasetBytes },
  };
}

function caller(context: RequestContext): { actor: string; role: string; ip?: string } {
  return {
    actor: context.principal?.name ?? "anonymous",
    role: context.principal?.role ?? "anonymous",
    ip: context.ip,
  };
}

async function login(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>(64 * 1024);
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token) throw badRequest('"token" is required');
  enforceLoginLimit(context.ip);
  const principal = await context.app.auth.authenticate(token);
  if (!principal) {
    registerLoginFailure(context.ip);
    await context.app.audit.append({
      actor: "unknown",
      role: "anonymous",
      action: "auth.login",
      outcome: "denied",
      ip: context.ip,
      meta: { reason: "invalid token" },
    });
    throw new HttpError(401, "invalid_token", "That token was not accepted");
  }
  clearLoginFailures(context.ip);
  await context.app.audit.append({
    actor: principal.name,
    role: principal.role,
    action: "auth.login",
    outcome: "success",
    ip: context.ip,
  });
  return { principal };
}

async function me(context: RequestContext): Promise<unknown> {
  return { principal: context.principal };
}

async function listTokens(context: RequestContext): Promise<unknown> {
  return { tokens: context.app.auth.list() };
}

async function createToken(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>();
  const name = asString(body, "name");
  const role = asString(body, "role");
  if (!["viewer", "operator", "admin"].includes(role)) throw badRequest('role must be "viewer", "operator" or "admin"');
  const created = await context.app.auth.createToken(name, role as "viewer" | "operator" | "admin");
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "auth.token.create",
    target: created.record.id,
    ip: context.ip,
    meta: { name, role },
  });
  return { token: created.token, record: created.record };
}

async function revokeToken(context: RequestContext): Promise<unknown> {
  const id = context.params.id ?? "";
  try {
    const revoked = await context.app.auth.revoke(id);
    if (!revoked) throw notFound(`Token ${id} not found`);
  } catch (error) {
    if (error instanceof Error && error.message.includes("last admin")) {
      throw conflict(error.message);
    }
    throw error;
  }
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "auth.token.revoke",
    target: id,
    ip: context.ip,
  });
  return { revoked: true };
}

async function dashboard(context: RequestContext): Promise<unknown> {
  return context.app.snapshot();
}

async function listModels(context: RequestContext): Promise<unknown> {
  const models = await context.app.gateway.inventory();
  const q = (context.query("q") ?? "").toLowerCase();
  const kind = context.query("kind");
  const filtered = models.filter((model) => {
    if (kind && model.kind !== kind) return false;
    if (!q) return true;
    return (
      model.name.includes(q) ||
      model.title.toLowerCase().includes(q) ||
      model.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  });
  return { models: filtered, stats: context.app.registry.stats() };
}

async function createModel(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>();
  const created = await context.app.registry.create({
    name: asString(body, "name"),
    title: optionalString(body, "title"),
    kind: asString(body, "kind") as never,
    description: optionalString(body, "description"),
    tags: Array.isArray(body.tags) ? body.tags.filter((tag): tag is string => typeof tag === "string") : undefined,
    license: optionalString(body, "license"),
    source: optionalString(body, "source"),
  });
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "registry.model.create",
    target: created.id,
    ip: context.ip,
    meta: { name: created.name, kind: created.kind },
  });
  return { model: created };
}

async function getModel(context: RequestContext): Promise<unknown> {
  const models = await context.app.gateway.inventory();
  const id = context.params.id ?? "";
  const model = models.find((entry) => entry.id === id || entry.name === id);
  if (!model) throw notFound(`Model ${id} not found`);
  return { model };
}

async function deleteModel(context: RequestContext): Promise<unknown> {
  const id = context.params.id ?? "";
  assertNotDeployed(context, id);
  const deleted = await context.app.registry.deleteModel(id);
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "registry.model.delete",
    target: deleted.id,
    ip: context.ip,
    meta: { name: deleted.name },
  });
  return { deleted: { id: deleted.id, name: deleted.name } };
}

async function uploadVersion(context: RequestContext): Promise<unknown> {
  const modelId = context.params.id ?? "";
  const versionParam = context.params.version ?? "";
  const filename = context.query("filename") ?? `${modelId}-${versionParam || "auto"}.bin`;
  if (filename.length > 200) throw badRequest("filename is too long");
  const uploadDir = path.join(context.app.config.dataDir, "uploads");
  const tempFile = path.join(uploadDir, `${context.requestId}.upload`);
  try {
    const streamed = await context.streamTo(tempFile, context.app.config.maxUploadBytes);
    if (streamed.sizeBytes === 0) throw badRequest("Uploaded artifact is empty");
    const record = await context.app.registry.addVersion(modelId, {
      sourcePath: tempFile,
      filename,
      version: versionParam === "auto" ? undefined : versionParam,
      runtimeHint: (context.query("runtimeHint") ?? undefined) as never,
      runtimeModel: context.query("runtimeModel"),
      notes: context.query("notes") ?? undefined,
    });
    await context.app.audit.append({
      actor: caller(context).actor,
      role: caller(context).role,
      action: "registry.version.upload",
      target: `${modelId}@${record.version}`,
      ip: context.ip,
      meta: { filename, sizeBytes: record.sizeBytes, sha256: record.sha256 },
    });
    return { version: record };
  } finally {
    await removeIfExists(tempFile);
  }
}

async function importVersion(context: RequestContext): Promise<unknown> {
  const modelId = context.params.id ?? "";
  const body = await context.body<Record<string, unknown>>();
  const record = await context.app.registry.importFromPath(modelId, {
    path: asString(body, "path"),
    version: optionalString(body, "version"),
    runtimeHint: optionalString(body, "runtimeHint") as never,
    runtimeModel: optionalString(body, "runtimeModel"),
    notes: optionalString(body, "notes"),
  });
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "registry.version.import",
    target: `${modelId}@${record.version}`,
    ip: context.ip,
    meta: { path: asString(body, "path"), sha256: record.sha256 },
  });
  return { version: record };
}

async function verifyVersion(context: RequestContext): Promise<unknown> {
  const modelId = context.params.id ?? "";
  const version = context.params.version ?? "";
  const record = await context.app.registry.verify(modelId, version);
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "registry.version.verify",
    target: `${modelId}@${version}`,
    outcome: record.status === "verified" ? "success" : "failure",
    ip: context.ip,
    meta: { status: record.status },
  });
  return { version: record };
}

async function downloadVersion(context: RequestContext): Promise<unknown> {
  const modelId = context.params.id ?? "";
  const version = context.params.version ?? "";
  const found = context.app.registry.getVersion(modelId, version);
  if (!found) throw notFound(`Version ${version} not found for model ${modelId}`);
  const file = context.app.registry.blobAbsolute(found.record.blobPath);
  const stat = await statOrNull(file);
  if (!stat) throw notFound("The artifact blob is missing from local storage; re-import it before downloading");
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "registry.version.download",
    target: `${found.model.name}@${version}`,
    ip: context.ip,
    meta: { filename: found.record.filename, sizeBytes: stat.size },
  });
  await sendFileDownload(context.res, file, found.record.filename);
  return undefined;
}

async function downloadDataset(context: RequestContext): Promise<unknown> {
  const dataset = context.app.registry.getDataset(context.params.id ?? "");
  if (!dataset) throw notFound(`Dataset ${context.params.id} not found`);
  const file = context.app.registry.blobAbsolute(dataset.blobPath);
  const stat = await statOrNull(file);
  if (!stat) throw notFound("The dataset blob is missing from local storage");
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "registry.dataset.download",
    target: dataset.id,
    ip: context.ip,
    meta: { filename: dataset.filename, sizeBytes: stat.size },
  });
  await sendFileDownload(context.res, file, dataset.filename, "application/octet-stream");
  return undefined;
}

async function deleteVersion(context: RequestContext): Promise<unknown> {
  const modelId = context.params.id ?? "";
  const version = context.params.version ?? "";
  assertNotDeployed(context, modelId, version);
  await context.app.registry.removeVersion(modelId, version);
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "registry.version.delete",
    target: `${modelId}@${version}`,
    ip: context.ip,
  });
  return { deleted: true };
}

async function listDatasets(context: RequestContext): Promise<unknown> {
  return { datasets: context.app.registry.listDatasets() };
}

async function createDataset(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>(context.app.config.maxDatasetBytes + 1024);
  const dataset = await context.app.registry.createDataset({
    name: asString(body, "name"),
    description: optionalString(body, "description"),
    format: (optionalString(body, "format") as "jsonl" | "csv" | undefined) ?? undefined,
    filename: optionalString(body, "filename"),
    content: asString(body, "content"),
  });
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "registry.dataset.create",
    target: dataset.id,
    ip: context.ip,
    meta: { name: dataset.name, rows: dataset.rows, labels: dataset.labels },
  });
  return { dataset };
}

async function uploadDataset(context: RequestContext): Promise<unknown> {
  const name = context.query("name") ?? "dataset";
  const format = (context.query("format") ?? "jsonl") as "jsonl" | "csv";
  if (format !== "jsonl" && format !== "csv") throw badRequest('format must be "jsonl" or "csv"');
  const filename = context.query("filename") ?? `dataset.${format}`;
  const uploadDir = path.join(context.app.config.dataDir, "uploads");
  const tempFile = path.join(uploadDir, `${context.requestId}.dataset`);
  try {
    await context.streamTo(tempFile, context.app.config.maxDatasetBytes);
    const dataset = await context.app.registry.createDataset({
      name,
      format,
      filename,
      sourcePath: tempFile,
    });
    await context.app.audit.append({
      actor: caller(context).actor,
      role: caller(context).role,
      action: "registry.dataset.upload",
      target: dataset.id,
      ip: context.ip,
      meta: { rows: dataset.rows },
    });
    return { dataset };
  } finally {
    await removeIfExists(tempFile);
  }
}

async function datasetRows(context: RequestContext): Promise<unknown> {
  const limit = Number.parseInt(context.query("limit") ?? "50", 10);
  return context.app.registry.readDataset(context.params.id ?? "", Number.isFinite(limit) ? limit : 50);
}

async function deleteDataset(context: RequestContext): Promise<unknown> {
  const id = context.params.id ?? "";
  await context.app.registry.deleteDataset(id);
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "registry.dataset.delete",
    target: id,
    ip: context.ip,
  });
  return { deleted: true };
}

async function discover(context: RequestContext): Promise<unknown> {
  const dir = context.query("dir");
  return context.app.registry.discover(dir ?? undefined);
}

async function registryStats(context: RequestContext): Promise<unknown> {
  return { stats: context.app.registry.stats() };
}

async function listRuntimes(context: RequestContext): Promise<unknown> {
  const force = context.query("probe") === "1";
  return { runtimes: await context.app.runtimes.descriptors(force) };
}

async function probeRuntime(context: RequestContext): Promise<unknown> {
  const id = context.params.id ?? "";
  const descriptors = await context.app.runtimes.descriptors(true);
  const descriptor = descriptors.find((entry) => entry.id === id);
  if (!descriptor) throw notFound(`Runtime ${id} is not registered`);
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "runtime.probe",
    target: id,
    ip: context.ip,
    meta: { status: descriptor.status },
  });
  return { runtime: descriptor };
}

async function smoke(context: RequestContext): Promise<unknown> {
  return context.app.runtimes.smoke();
}

async function generateText(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>(256 * 1024);
  return context.app.gateway.generateText(
    {
      prompt: asString(body, "prompt"),
      model: optionalString(body, "model") ?? null,
      maxTokens: typeof body.maxTokens === "number" ? body.maxTokens : undefined,
      temperature: typeof body.temperature === "number" ? body.temperature : undefined,
    },
    caller(context),
  );
}

async function embed(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>(256 * 1024);
  const input = Array.isArray(body.input) ? body.input : typeof body.input === "string" ? [body.input] : null;
  if (!input) throw badRequest('"input" must be a string or an array of strings');
  return context.app.gateway.embed(
    { input: input.filter((entry): entry is string => typeof entry === "string"), model: optionalString(body, "model") ?? null },
    caller(context),
  );
}

async function classify(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>(64 * 1024);
  return context.app.gateway.classify(
    {
      text: asString(body, "text"),
      datasetId: asString(body, "datasetId"),
      model: optionalString(body, "model") ?? null,
    },
    caller(context),
  );
}

async function infer(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>(256 * 1024);
  const capability = asString(body, "capability") as Capability;
  if (!CAPABILITIES.includes(capability)) {
    throw badRequest(`capability must be one of: ${CAPABILITIES.join(", ")}`);
  }
  const nested = body.input;
  const input =
    nested && typeof nested === "object" && !Array.isArray(nested) ? (nested as Record<string, unknown>) : body;
  return context.app.gateway.infer(
    { capability, model: optionalString(body, "model") ?? null, input },
    caller(context),
  );
}

async function inferenceCapabilities(context: RequestContext): Promise<unknown> {
  return { capabilities: await context.app.gateway.capabilityCatalog() };
}

async function runEval(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>();
  const mode = optionalString(body, "mode") ?? "classify";
  if (mode !== "classify" && mode !== "embed") throw badRequest('mode must be "classify" or "embed"');
  const result = await evaluateDataset(context.app.registry, {
    datasetId: asString(body, "datasetId"),
    mode,
    holdout: typeof body.holdout === "number" ? body.holdout : undefined,
  });
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "eval.run",
    target: result.dataset.id,
    ip: context.ip,
    meta: { mode: result.mode, metrics: result.metrics },
  });
  return { evaluation: result };
}

async function imagesUnsupported(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>().catch(() => ({}));
  return context.app.gateway.unsupported("image.generate", caller(context), optionalString(body, "model") ?? "image");
}

async function audioUnsupported(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>().catch(() => ({}));
  const capability = context.url.pathname.endsWith("synthesize") ? "audio.synthesize" : "audio.transcribe";
  return context.app.gateway.unsupported(capability, caller(context), optionalString(body, "model") ?? "audio");
}

async function listJobs(context: RequestContext): Promise<unknown> {
  return {
    jobs: context.app.jobs.list({
      status: context.query("status") ?? undefined,
      workflow: context.query("workflow") ?? undefined,
      limit: Number.parseInt(context.query("limit") ?? "50", 10) || 50,
    }),
    stats: context.app.jobs.stats(),
  };
}

async function createJob(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>();
  const workflow = asString(body, "workflow");
  const input = body.input && typeof body.input === "object" && !Array.isArray(body.input) ? (body.input as Record<string, unknown>) : {};
  const job = await context.app.jobs.create({
    workflow: workflow as never,
    input,
    actor: { actor: caller(context).actor, role: caller(context).role },
  });
  return { job };
}

async function getJob(context: RequestContext): Promise<unknown> {
  return { job: context.app.jobs.get(context.params.id ?? "") };
}

async function cancelJob(context: RequestContext): Promise<unknown> {
  const job = await context.app.jobs.cancel(context.params.id ?? "", {
    actor: caller(context).actor,
    role: caller(context).role,
  });
  return { job };
}

async function jobLogs(context: RequestContext): Promise<unknown> {
  const limit = Number.parseInt(context.query("limit") ?? "200", 10) || 200;
  return { logs: await context.app.jobs.logs(context.params.id ?? "", limit) };
}

async function listDeployments(context: RequestContext): Promise<unknown> {
  return { deployments: context.app.deployments.list(), environments: ENVIRONMENTS };
}

async function promoteDeployment(context: RequestContext): Promise<unknown> {
  const environment = context.params.environment ?? "";
  const body = await context.body<Record<string, unknown>>();
  const model = asString(body, "model");
  const version = optionalString(body, "version");
  const ref = version ? `${model}@${version}` : model;
  const deployment = await context.app.deployments.promote(environment, ref, {
    actor: caller(context).actor,
    role: caller(context).role,
    ip: context.ip,
  });
  return { deployment };
}

async function rollbackDeployment(context: RequestContext): Promise<unknown> {
  const environment = context.params.environment ?? "";
  const deployment = await context.app.deployments.rollback(environment, {
    actor: caller(context).actor,
    role: caller(context).role,
    ip: context.ip,
  });
  return { deployment };
}

async function deploymentHealth(context: RequestContext): Promise<unknown> {
  const report = await context.app.deployments.health(context.params.environment ?? "", {
    actor: caller(context).actor,
    role: caller(context).role,
    ip: context.ip,
  });
  return { health: report };
}

async function listIntegrations(context: RequestContext): Promise<unknown> {
  return { integrations: await context.app.integrations.list() };
}

async function getIntegration(context: RequestContext): Promise<unknown> {
  const app = context.params.app ?? "";
  if (!isIntegrationApp(app)) throw notFound(`Unknown integration app "${app}"`);
  return { integration: await context.app.integrations.view(app) };
}

async function handshake(context: RequestContext): Promise<unknown> {
  const app = context.params.app ?? "";
  if (!isIntegrationApp(app)) throw notFound(`Unknown integration app "${app}"`);
  const payload = await context.app.integrations.handshake(app);
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "integration.handshake",
    target: app,
    ip: context.ip,
    meta: { keyId: payload.keyId, readiness: payload.availability.mode },
  });
  return { handshake: payload };
}

async function publicKey(context: RequestContext): Promise<unknown> {
  return {
    algorithm: "ed25519",
    keyId: context.app.integrations.signingKeyId,
    publicKey: context.app.integrations.publicKey,
  };
}

async function verifyHandshake(context: RequestContext): Promise<unknown> {
  const body = await context.body<Record<string, unknown>>();
  if (!body.payload || typeof body.payload !== "object") throw badRequest('"payload" must be the unsigned handshake object');
  const signature = asString(body, "signature");
  const valid = context.app.integrations.verify(body.payload as never, signature);
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "integration.verify",
    target: context.params.app ?? "",
    outcome: valid ? "success" : "failure",
    ip: context.ip,
  });
  return { valid };
}

async function auditHistory(context: RequestContext): Promise<unknown> {
  const limit = Number.parseInt(context.query("limit") ?? "100", 10) || 100;
  return { entries: await context.app.audit.list({ limit, action: context.query("action") ?? undefined }) };
}

async function securitySummary(context: RequestContext): Promise<unknown> {
  const providers = await loadProviderConfig(context.app.config.providerConfigPath);
  return {
    authRequired: context.app.config.authRequired,
    simulatedOutputEnabled: context.app.config.enableSimulated,
    tokens: context.app.auth.list(),
    externalProviders: providers.providers.map((provider) => ({
      id: provider.id,
      label: provider.label,
      enabled: provider.enabled,
      apiKeyEnv: provider.apiKeyEnv,
      capabilityCount: provider.capabilities.length,
    })),
    integrations: {
      algorithm: "ed25519",
      keyId: context.app.integrations.signingKeyId,
    },
    limits: {
      maxUploadBytes: context.app.config.maxUploadBytes,
      maxDatasetBytes: context.app.config.maxDatasetBytes,
    },
    dataDir: context.app.config.dataDir,
  };
}

async function securityScan(context: RequestContext): Promise<unknown> {
  const dataDir = context.app.config.dataDir;
  const targets = [context.app.config.providerConfigPath, path.join(dataDir, "registry", "models"), path.join(dataDir, "auth", "tokens.json")];
  const findings: Array<{ file: string; rule: string; count: number; sample: string }> = [];
  let scanned = 0;
  for (const target of targets) {
    const files = await expandFiles(target);
    for (const file of files) {
      if (file.endsWith(".pem") || file.endsWith("pepper") || file.endsWith("bootstrap-token.txt")) continue;
      let content: string;
      try {
        const stat = await fs.stat(file);
        if (stat.size > 4 * 1024 * 1024) continue;
        content = await fs.readFile(file, "utf8");
      } catch {
        continue;
      }
      scanned += 1;
      for (const finding of scanForSecrets(content)) {
        findings.push({ file: path.relative(dataDir, file), rule: finding.rule, count: finding.count, sample: finding.sample });
      }
    }
  }
  await context.app.audit.append({
    actor: caller(context).actor,
    role: caller(context).role,
    action: "security.scan",
    outcome: findings.length === 0 ? "success" : "denied",
    ip: context.ip,
    meta: { files: scanned, findings: findings.length },
  });
  return { scannedAt: nowIso(), filesScanned: scanned, clean: findings.length === 0, findings };
}

async function serviceLogs(context: RequestContext): Promise<unknown> {
  const limit = Number.parseInt(context.query("limit") ?? "200", 10) || 200;
  return { logs: context.app.logger.recent(limit) };
}

function asString(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || value.trim().length === 0) throw badRequest(`"${key}" is required`);
  return value.trim();
}

function optionalString(body: Record<string, unknown>, key: string): string | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw badRequest(`"${key}" must be a string`);
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function assertNotDeployed(context: RequestContext, modelId: string, version?: string): void {
  for (const deployment of context.app.deployments.list()) {
    for (const target of [deployment.model, deployment.candidate]) {
      if (!target) continue;
      if (target.modelId !== modelId) continue;
      if (version && target.version !== version) continue;
      if (deployment.status !== "idle" && deployment.status !== "rolled-back") {
        throw conflict(
          `Model ${target.modelName}@${target.version} is deployed in ${deployment.environment}; roll it back before deleting`,
        );
      }
    }
  }
}

async function expandFiles(target: string): Promise<string[]> {
  try {
    const stat = await fs.stat(target);
    if (stat.isFile()) return [target];
    if (!stat.isDirectory()) return [];
  } catch {
    return [];
  }
  const entries = await fs.readdir(target, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) files.push(...(await expandFiles(full)));
    else if (entry.isFile() && entry.name.endsWith(".json")) files.push(full);
  }
  return files;
}

function enforceLoginLimit(ip: string): void {
  const entry = loginFailures.get(ip);
  if (!entry) return;
  if (Date.now() > entry.resetAt) {
    loginFailures.delete(ip);
    return;
  }
  if (entry.count >= LOGIN_MAX_FAILURES) {
    throw new HttpError(429, "rate_limited", "Too many failed login attempts. Try again later.");
  }
}

function registerLoginFailure(ip: string): void {
  const entry = loginFailures.get(ip);
  if (!entry || Date.now() > entry.resetAt) {
    loginFailures.set(ip, { count: 1, resetAt: Date.now() + LOGIN_WINDOW_MS });
    return;
  }
  entry.count += 1;
}

function clearLoginFailures(ip: string): void {
  loginFailures.delete(ip);
}
