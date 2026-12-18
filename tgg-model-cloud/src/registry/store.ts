import crypto from "node:crypto";
import path from "node:path";
import { createReadStream, createWriteStream, promises as fs } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import {
  ensureDir,
  formatBytes,
  hashFile,
  newId,
  nowIso,
  pathExists,
  removeIfExists,
  resolveWithin,
  statOrNull,
  writeJsonAtomic,
} from "../core/fsx.ts";
import { badRequest, conflict, notFound, payloadTooLarge } from "../core/errors.ts";
import {
  CAPABILITIES,
  MODEL_FORMATS,
  MODEL_KINDS,
  RUNTIME_HINTS,
  capabilitiesForKind,
  formatFromFilename,
  parseModelRef,
} from "./types.ts";
import type {
  CreateModelInput,
  DatasetRecord,
  ModelFormat,
  ModelRecord,
  RegistryStats,
  RuntimeHint,
  VersionRecord,
} from "./types.ts";

const SLUG_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export interface RegistryOptions {
  dataDir: string;
  maxUploadBytes: number;
  maxDatasetBytes: number;
  modelDirs: string[];
}

export interface AddVersionInput {
  /** Copy from this path (must already be inside an allowed root when imported through the API). */
  sourcePath?: string;
  /** In-memory payload, used by tests and small uploads. */
  data?: Buffer;
  filename: string;
  format?: ModelFormat;
  version?: string;
  runtimeHint?: RuntimeHint | null;
  runtimeModel?: string | null;
  notes?: string;
  metrics?: Record<string, number>;
}

export interface DiscoveredModelFile {
  path: string;
  filename: string;
  format: ModelFormat;
  sizeBytes: number;
  alreadyRegistered: boolean;
  registrationCheck: "matched" | "unmatched" | "unverified";
  registeredModel?: string;
  registeredVersion?: string;
}

export class ModelRegistry {
  private readonly dataDir: string;
  private readonly modelsDir: string;
  private readonly datasetsDir: string;
  private readonly blobsDir: string;
  private readonly options: RegistryOptions;
  private models = new Map<string, ModelRecord>();
  private datasets = new Map<string, DatasetRecord>();

  constructor(options: RegistryOptions) {
    this.options = options;
    this.dataDir = options.dataDir;
    this.modelsDir = path.join(this.dataDir, "registry", "models");
    this.datasetsDir = path.join(this.dataDir, "registry", "datasets");
    this.blobsDir = path.join(this.dataDir, "blobs");
  }

  async init(): Promise<void> {
    await Promise.all([ensureDir(this.modelsDir), ensureDir(this.datasetsDir), ensureDir(this.blobsDir)]);
    const modelEntries = await fs.readdir(this.modelsDir, { withFileTypes: true });
    for (const entry of modelEntries) {
      if (!entry.isDirectory()) continue;
      const file = path.join(this.modelsDir, entry.name, "model.json");
      try {
        const record = JSON.parse(await fs.readFile(file, "utf8")) as ModelRecord;
        this.models.set(record.id, record);
      } catch {
        // Skip an unreadable record instead of taking the whole registry down.
      }
    }
    const datasetEntries = await fs.readdir(this.datasetsDir, { withFileTypes: true });
    for (const entry of datasetEntries) {
      if (!entry.isDirectory()) continue;
      try {
        const record = JSON.parse(await fs.readFile(path.join(this.datasetsDir, entry.name, "dataset.json"), "utf8")) as DatasetRecord;
        this.datasets.set(record.id, record);
      } catch {
        // ignore
      }
    }
  }

  list(): ModelRecord[] {
    return [...this.models.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  listDatasets(): DatasetRecord[] {
    return [...this.datasets.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  get(id: string): ModelRecord | null {
    return this.models.get(id) ?? null;
  }

  findByName(name: string): ModelRecord | null {
    return this.list().find((model) => model.name === name) ?? null;
  }

  getDataset(id: string): DatasetRecord | null {
    return this.datasets.get(id) ?? null;
  }

  async create(input: CreateModelInput): Promise<ModelRecord> {
    const name = input.name.trim().toLowerCase();
    if (!SLUG_PATTERN.test(name)) {
      throw badRequest("Model name must be a slug of 2-64 lowercase characters: a-z, 0-9, dot, dash or underscore");
    }
    if (this.findByName(name)) throw conflict(`Model name "${name}" already exists`);
    if (!MODEL_KINDS.includes(input.kind)) throw badRequest(`Unknown model kind "${String(input.kind)}"`);

    const capabilities = input.capabilities && input.capabilities.length > 0
      ? input.capabilities
      : capabilitiesForKind(input.kind);
    for (const capability of capabilities) {
      if (!CAPABILITIES.includes(capability)) throw badRequest(`Unknown capability "${String(capability)}"`);
    }

    const timestamp = nowIso();
    const record: ModelRecord = {
      id: newId("mdl"),
      name,
      title: (input.title ?? input.name).trim(),
      kind: input.kind,
      description: input.description?.trim() ?? "",
      capabilities,
      tags: (input.tags ?? []).map((tag) => tag.trim()).filter(Boolean).slice(0, 32),
      license: input.license?.trim(),
      source: input.source?.trim() || "upload",
      createdAt: timestamp,
      updatedAt: timestamp,
      versions: [],
    };
    this.models.set(record.id, record);
    await this.persist(record);
    return record;
  }

  async deleteModel(id: string): Promise<ModelRecord> {
    const record = this.models.get(id);
    if (!record) throw notFound(`Model ${id} not found`);
    this.models.delete(id);
    await removeIfExists(path.join(this.modelsDir, id));
    await this.persistAllGcBlobs();
    return record;
  }

  async addVersion(modelId: string, input: AddVersionInput): Promise<VersionRecord> {
    const record = this.models.get(modelId);
    if (!record) throw notFound(`Model ${modelId} not found`);
    if (!input.sourcePath && !input.data) throw badRequest("addVersion requires sourcePath or data");
    if (input.sourcePath && input.data) throw badRequest("Provide either sourcePath or data, not both");

    const filename = path.basename(input.filename);
    if (!filename || filename.length > 200) throw badRequest("Invalid filename");
    const format = input.format ?? formatFromFilename(filename);
    if (!MODEL_FORMATS.includes(format)) throw badRequest(`Unknown model format "${String(format)}"`);

    const version = input.version?.trim() || this.nextVersion(record);
    if (!VERSION_PATTERN.test(version)) throw badRequest("Version must match [A-Za-z0-9][A-Za-z0-9._-]{0,63}");
    if (record.versions.some((entry) => entry.version === version)) {
      throw conflict(`Version ${version} already exists for ${record.name}`);
    }
    if (input.runtimeHint && !RUNTIME_HINTS.includes(input.runtimeHint)) {
      throw badRequest(`Unknown runtime hint "${String(input.runtimeHint)}"`);
    }
    if (input.metrics) {
      for (const value of Object.values(input.metrics)) {
        if (typeof value !== "number" || !Number.isFinite(value)) throw badRequest("metrics values must be finite numbers");
      }
    }

    if (input.sourcePath) {
      const stat = await statOrNull(input.sourcePath);
      if (!stat) throw badRequest(`Source file not found: ${filename}`);
      if (stat.size > this.options.maxUploadBytes) {
        throw payloadTooLarge(`Artifact is ${formatBytes(stat.size)}; limit is ${formatBytes(this.options.maxUploadBytes)}`);
      }
    }
    if (input.data && input.data.byteLength > this.options.maxUploadBytes) {
      throw payloadTooLarge(`Artifact is ${formatBytes(input.data.byteLength)}; limit is ${formatBytes(this.options.maxUploadBytes)}`);
    }

    const ingested = await this.ingest(input.sourcePath, input.data);
    const versionRecord: VersionRecord = {
      version,
      filename,
      format,
      sizeBytes: ingested.sizeBytes,
      sha256: ingested.sha256,
      blobPath: ingested.blobPath,
      runtimeHint: input.runtimeHint ?? null,
      runtimeModel: input.runtimeModel?.trim() || null,
      status: "verified",
      verifiedAt: nowIso(),
      createdAt: nowIso(),
      notes: input.notes?.trim(),
      metrics: input.metrics,
    };
    record.versions.push(versionRecord);
    record.updatedAt = nowIso();
    await this.persist(record);
    return versionRecord;
  }

  async verify(modelId: string, version: string): Promise<VersionRecord> {
    const { model, record } = this.requireVersion(modelId, version);
    const blob = this.blobAbsolute(record.blobPath);
    const stat = await statOrNull(blob);
    if (!stat) {
      record.status = "missing";
      record.verifiedAt = nowIso();
      model.updatedAt = nowIso();
      await this.persist(model);
      return record;
    }
    const digest = await hashFile(blob);
    record.status = digest.sha256 === record.sha256 && digest.sizeBytes === record.sizeBytes ? "verified" : "corrupt";
    record.verifiedAt = nowIso();
    model.updatedAt = nowIso();
    await this.persist(model);
    return record;
  }

  async recordMetrics(modelId: string, version: string, metrics: Record<string, number>): Promise<VersionRecord> {
    const { model, record } = this.requireVersion(modelId, version);
    record.metrics = { ...(record.metrics ?? {}), ...metrics };
    model.updatedAt = nowIso();
    await this.persist(model);
    return record;
  }

  async removeVersion(modelId: string, version: string): Promise<void> {
    const model = this.models.get(modelId);
    if (!model) throw notFound(`Model ${modelId} not found`);
    const existing = model.versions.find((entry) => entry.version === version);
    if (!existing) throw notFound(`Version ${version} not found`);
    model.versions = model.versions.filter((entry) => entry.version !== version);
    model.updatedAt = nowIso();
    this.models.set(model.id, model);
    await this.persist(model);
    const stillReferenced = this.list().some((entry) => entry.versions.some((versionRecord) => versionRecord.blobPath === existing.blobPath));
    if (!stillReferenced) await removeIfExists(this.blobAbsolute(existing.blobPath));
  }

  resolve(ref: string): { model: ModelRecord; version: VersionRecord } {
    const parsed = parseModelRef(ref);
    const model = this.get(parsed.model) ?? this.findByName(parsed.model);
    if (!model) throw notFound(`Model "${parsed.model}" is not registered`);
    if (model.versions.length === 0) throw conflict(`Model "${model.name}" has no installed version; upload or import an artifact first`);
    const version = parsed.version
      ? model.versions.find((entry) => entry.version === parsed.version)
      : model.versions[model.versions.length - 1];
    if (!version) throw notFound(`Version "${parsed.version}" not found for ${model.name}`);
    return { model, version };
  }

  getVersion(modelId: string, version: string): { model: ModelRecord; record: VersionRecord } | null {
    const model = this.models.get(modelId);
    if (!model) return null;
    const record = model.versions.find((entry) => entry.version === version);
    return record ? { model, record } : null;
  }

  blobAbsolute(blobPath: string): string {
    const resolved = resolveWithin(this.dataDir, blobPath);
    if (!resolved) throw badRequest("Invalid blob reference");
    return resolved;
  }

  async readDataset(datasetId: string, limit = 200): Promise<{ dataset: DatasetRecord; rows: Array<Record<string, unknown>> }> {
    const dataset = this.datasets.get(datasetId);
    if (!dataset) throw notFound(`Dataset ${datasetId} not found`);
    const raw = await fs.readFile(this.blobAbsolute(dataset.blobPath), "utf8");
    const rows = parseDataset(raw, dataset.format).slice(0, Math.min(Math.max(limit, 1), 5000));
    return { dataset, rows };
  }

  async createDataset(input: {
    name: string;
    description?: string;
    format?: "jsonl" | "csv";
    filename?: string;
    content?: string;
    sourcePath?: string;
  }): Promise<DatasetRecord> {
    if (!input.content && !input.sourcePath) throw badRequest("Dataset needs content or a sourcePath");
    if (input.content && Buffer.byteLength(input.content) > this.options.maxDatasetBytes) {
      throw payloadTooLarge(`Dataset exceeds ${formatBytes(this.options.maxDatasetBytes)}`);
    }
    const format = input.format ?? inferDatasetFormat(input.filename ?? "dataset.jsonl");
    let content: string;
    if (input.sourcePath) {
      const stat = await statOrNull(input.sourcePath);
      if (!stat) throw badRequest("Dataset file not found");
      if (stat.size > this.options.maxDatasetBytes) throw payloadTooLarge("Dataset too large");
      content = await fs.readFile(input.sourcePath, "utf8");
    } else {
      content = input.content ?? "";
    }
    const rows = parseDataset(content, format);
    if (rows.length === 0) throw badRequest("Dataset has no rows");
    const fields = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    if (fields.length === 0) throw badRequest("Dataset rows must be objects with fields");
    const labels = [...new Set(rows.map((row) => row.label).filter((label): label is string => typeof label === "string"))];

    const buffer = Buffer.from(content, "utf8");
    const ingested = await this.ingest(undefined, buffer);
    const dataset: DatasetRecord = {
      id: newId("ds"),
      name: input.name.trim() || "dataset",
      description: input.description?.trim() ?? "",
      format,
      filename: path.basename(input.filename ?? `dataset.${format}`),
      sha256: ingested.sha256,
      sizeBytes: ingested.sizeBytes,
      rows: rows.length,
      fields,
      labels,
      blobPath: ingested.blobPath,
      createdAt: nowIso(),
    };
    this.datasets.set(dataset.id, dataset);
    await ensureDir(path.join(this.datasetsDir, dataset.id));
    await writeJsonAtomic(path.join(this.datasetsDir, dataset.id, "dataset.json"), dataset);
    return dataset;
  }

  async deleteDataset(id: string): Promise<void> {
    const dataset = this.datasets.get(id);
    if (!dataset) throw notFound(`Dataset ${id} not found`);
    this.datasets.delete(id);
    await removeIfExists(path.join(this.datasetsDir, id));
    const referenced = [...this.datasets.values()].some((entry) => entry.blobPath === dataset.blobPath);
    if (!referenced) await removeIfExists(this.blobAbsolute(dataset.blobPath));
  }

  stats(): RegistryStats {
    const models = this.list();
    const versions = models.flatMap((model) => model.versions);
    const byKind: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    for (const model of models) byKind[model.kind] = (byKind[model.kind] ?? 0) + 1;
    for (const version of versions) byStatus[version.status] = (byStatus[version.status] ?? 0) + 1;
    return {
      models: models.length,
      versions: versions.length,
      datasets: this.datasets.size,
      totalVersionBytes: versions.reduce((sum, version) => sum + version.sizeBytes, 0),
      byKind,
      byStatus,
    };
  }

  /** Scan local model directories. Discovery only: nothing is downloaded or registered implicitly. */
  async discover(requestedDir?: string): Promise<{ roots: string[]; files: DiscoveredModelFile[] }> {
    const roots = requestedDir ? [path.resolve(requestedDir)] : this.options.modelDirs;
    if (requestedDir) {
      const [root] = roots;
      const allowedRoots = this.options.modelDirs.filter((allowed) => isWithin(allowed, root));
      if (!allowedRoots.length) throw badRequest("Directory is outside the configured model directories (TGG_MODEL_DIRS)");
      const realRoot = await fs.realpath(root).catch(() => null);
      if (!realRoot) return { roots, files: [] };
      const realAllowedRoots = await Promise.all(allowedRoots.map((allowed) => fs.realpath(allowed).catch(() => null)));
      if (!realAllowedRoots.some((allowed) => allowed && isWithin(allowed, realRoot))) {
        throw badRequest("Directory is outside the configured model directories (TGG_MODEL_DIRS)");
      }
    }

    const registeredBySize = new Map<number, Map<string, { model: string; version: string }>>();
    for (const model of this.list()) {
      for (const version of model.versions) {
        const byDigest = registeredBySize.get(version.sizeBytes) ?? new Map();
        if (!byDigest.has(version.sha256)) byDigest.set(version.sha256, { model: model.name, version: version.version });
        registeredBySize.set(version.sizeBytes, byDigest);
      }
    }

    const files: DiscoveredModelFile[] = [];
    for (const root of roots) await this.scanDir(root, 0, files);
    for (const file of files) {
      const candidates = registeredBySize.get(file.sizeBytes);
      if (!candidates) continue;
      const digest = await hashFile(file.path).catch(() => null);
      if (!digest || digest.sizeBytes !== file.sizeBytes) {
        file.registrationCheck = "unverified";
        continue;
      }
      const match = candidates.get(digest.sha256);
      if (match) {
        file.registrationCheck = "matched";
        file.alreadyRegistered = true;
        file.registeredModel = match.model;
        file.registeredVersion = match.version;
      }
    }
    files.sort((a, b) => a.path.localeCompare(b.path));
    return { roots, files };
  }

  async importFromPath(modelId: string, input: {
    path: string;
    version?: string;
    filename?: string;
    runtimeHint?: RuntimeHint | null;
    runtimeModel?: string | null;
    notes?: string;
  }): Promise<VersionRecord> {
    const resolved = path.isAbsolute(input.path)
      ? path.resolve(input.path)
      : path.resolve(this.options.modelDirs[0] ?? this.dataDir, input.path);
    const allowed = this.options.modelDirs.some((root) => {
      const relative = path.relative(root, resolved);
      return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
    });
    if (!allowed) throw badRequest("Import path must be inside a configured model directory");
    return this.addVersion(modelId, {
      sourcePath: resolved,
      filename: input.filename ?? path.basename(resolved),
      version: input.version,
      runtimeHint: input.runtimeHint,
      runtimeModel: input.runtimeModel,
      notes: input.notes,
    });
  }

  private async scanDir(dir: string, depth: number, out: DiscoveredModelFile[]): Promise<void> {
    if (depth > 3) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await this.scanDir(full, depth + 1, out);
        continue;
      }
      if (!entry.isFile()) continue;
      const format = formatFromFilename(entry.name);
      if (!["gguf", "onnx", "safetensors", "bin"].includes(format)) continue;
      const stat = await statOrNull(full);
      if (!stat) continue;
      out.push({
        path: full,
        filename: entry.name,
        format,
        sizeBytes: stat.size,
        alreadyRegistered: false,
        registrationCheck: "unmatched",
      });
    }
  }

  private requireVersion(modelId: string, version: string): { model: ModelRecord; record: VersionRecord } {
    const found = this.getVersion(modelId, version);
    if (!found) throw notFound(`Version ${version} not found for model ${modelId}`);
    return { model: found.model, record: found.record };
  }

  private nextVersion(model: ModelRecord): string {
    let index = model.versions.length;
    let candidate = `1.0.${index}`;
    while (model.versions.some((entry) => entry.version === candidate)) {
      index += 1;
      candidate = `1.0.${index}`;
    }
    return candidate;
  }

  private async ingest(sourcePath: string | undefined, data: Buffer | undefined): Promise<{ sha256: string; sizeBytes: number; blobPath: string }> {
    await ensureDir(this.blobsDir);
    const temp = path.join(this.blobsDir, `.incoming-${crypto.randomBytes(8).toString("hex")}`);
    const hash = crypto.createHash("sha256");
    let sizeBytes = 0;

    if (data) {
      hash.update(data);
      sizeBytes = data.byteLength;
      await fs.writeFile(temp, data, { mode: 0o600 });
    } else if (sourcePath) {
      const meter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          hash.update(chunk);
          sizeBytes += chunk.byteLength;
          callback(null, chunk);
        },
      });
      await pipeline(createReadStream(sourcePath), meter, createWriteStream(temp, { mode: 0o600 }));
    } else {
      throw badRequest("Nothing to ingest");
    }

    const sha256 = hash.digest("hex");
    const blobName = `sha256-${sha256}`;
    const blobPath = path.join("blobs", blobName);
    const destination = path.join(this.blobsDir, blobName);
    if (await pathExists(destination)) {
      await removeIfExists(temp);
    } else {
      await fs.rename(temp, destination);
      await fs.chmod(destination, 0o600);
    }
    return { sha256, sizeBytes, blobPath };
  }

  private async persist(model: ModelRecord): Promise<void> {
    this.models.set(model.id, model);
    await writeJsonAtomic(path.join(this.modelsDir, model.id, "model.json"), model);
  }

  private async persistAllGcBlobs(): Promise<void> {
    const referenced = new Set(
      this.list().flatMap((model) => model.versions.map((version) => path.basename(version.blobPath))),
    );
    for (const dataset of this.datasets.values()) referenced.add(path.basename(dataset.blobPath));
    let entries;
    try {
      entries = await fs.readdir(this.blobsDir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.startsWith(".incoming-")) continue;
      if (!referenced.has(entry)) await removeIfExists(path.join(this.blobsDir, entry));
    }
  }
}

function inferDatasetFormat(filename: string): "jsonl" | "csv" {
  return filename.toLowerCase().endsWith(".csv") ? "csv" : "jsonl";
}

export function parseDataset(content: string, format: "jsonl" | "csv"): Array<Record<string, unknown>> {
  if (format === "csv") return parseCsv(content);
  const rows: Array<Record<string, unknown>> = [];
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw badRequest("Dataset is not valid JSONL: every non-empty line must be a JSON object");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw badRequest("Dataset rows must be JSON objects");
    }
    rows.push(parsed as Record<string, unknown>);
  }
  return rows;
}

function parseCsv(content: string): Array<Record<string, unknown>> {
  const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) throw badRequest("CSV dataset needs a header row and at least one data row");
  const header = splitCsvLine(lines[0]);
  const rows: Array<Record<string, unknown>> = [];
  for (const line of lines.slice(1)) {
    const values = splitCsvLine(line);
    const row: Record<string, unknown> = {};
    header.forEach((key, index) => {
      row[key] = values[index] ?? "";
    });
    rows.push(row);
  }
  return rows;
}

function splitCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      values.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }
  values.push(current.trim());
  return values;
}

function isWithin(root: string, candidate: string): boolean {
  return candidate === root || resolveWithin(root, path.relative(root, candidate)) !== null;
}
