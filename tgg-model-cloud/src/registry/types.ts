export const MODEL_KINDS = ["text", "embedding", "classification", "image", "audio", "multimodal", "other"] as const;
export type ModelKind = (typeof MODEL_KINDS)[number];

export const CAPABILITIES = [
  "text.generate",
  "text.embed",
  "text.classify",
  "image.generate",
  "audio.transcribe",
  "audio.synthesize",
  "multimodal.understand",
] as const;
export type Capability = (typeof CAPABILITIES)[number];

export const RUNTIME_HINTS = ["ollama", "llamacpp", "builtin-embedding", "builtin-classifier", "external"] as const;
export type RuntimeHint = (typeof RUNTIME_HINTS)[number];

export const MODEL_FORMATS = ["gguf", "onnx", "safetensors", "bin", "json", "csv", "unknown"] as const;
export type ModelFormat = (typeof MODEL_FORMATS)[number];

export type VersionStatus = "registered" | "verified" | "missing" | "corrupt";

export interface VersionRecord {
  version: string;
  filename: string;
  format: ModelFormat;
  sizeBytes: number;
  sha256: string;
  /** Path relative to the data directory, e.g. blobs/sha256-<hex>. */
  blobPath: string;
  runtimeHint: RuntimeHint | null;
  /** Model name/tag inside the runtime, e.g. an Ollama tag. Separate from the registry name. */
  runtimeModel: string | null;
  status: VersionStatus;
  verifiedAt?: string;
  createdAt: string;
  notes?: string;
  metrics?: Record<string, number>;
}

export interface ModelRecord {
  id: string;
  name: string;
  title: string;
  kind: ModelKind;
  description: string;
  capabilities: Capability[];
  tags: string[];
  license?: string;
  source: string;
  createdAt: string;
  updatedAt: string;
  versions: VersionRecord[];
}

export interface CreateModelInput {
  name: string;
  title?: string;
  kind: ModelKind;
  description?: string;
  capabilities?: Capability[];
  tags?: string[];
  license?: string;
  source?: string;
}

export interface DatasetRecord {
  id: string;
  name: string;
  description: string;
  format: "jsonl" | "csv";
  filename: string;
  sha256: string;
  sizeBytes: number;
  rows: number;
  fields: string[];
  labels: string[];
  blobPath: string;
  createdAt: string;
}

export interface RegistryStats {
  models: number;
  versions: number;
  datasets: number;
  totalVersionBytes: number;
  byKind: Record<string, number>;
  byStatus: Record<string, number>;
}

export function capabilitiesForKind(kind: ModelKind): Capability[] {
  switch (kind) {
    case "text":
      return ["text.generate"];
    case "embedding":
      return ["text.embed"];
    case "classification":
      return ["text.classify"];
    case "image":
      return ["image.generate"];
    case "audio":
      return ["audio.transcribe", "audio.synthesize"];
    case "multimodal":
      return ["multimodal.understand"];
    default:
      return [];
  }
}

export function formatFromFilename(filename: string): ModelFormat {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".gguf")) return "gguf";
  if (lower.endsWith(".onnx")) return "onnx";
  if (lower.endsWith(".safetensors")) return "safetensors";
  if (lower.endsWith(".bin") || lower.endsWith(".pt") || lower.endsWith(".pth")) return "bin";
  if (lower.endsWith(".json") || lower.endsWith(".jsonl")) return "json";
  if (lower.endsWith(".csv")) return "csv";
  return "unknown";
}

/** Model ref grammar: <id|name>[@<version>]. */
export interface ModelRef {
  model: string;
  version?: string;
}

export function parseModelRef(ref: string): ModelRef {
  const trimmed = ref.trim();
  const at = trimmed.lastIndexOf("@");
  if (at > 0) {
    return { model: trimmed.slice(0, at), version: trimmed.slice(at + 1) };
  }
  return { model: trimmed };
}
