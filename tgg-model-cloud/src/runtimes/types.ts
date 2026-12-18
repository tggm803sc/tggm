import type { Capability } from "../registry/types.ts";

export type RuntimeStatus = "available" | "awaiting-infrastructure" | "disabled" | "error";

export interface RuntimeDescriptor {
  id: string;
  label: string;
  status: RuntimeStatus;
  capabilities: Capability[];
  reason: string;
  checkedAt: string;
  models?: string[];
  detail?: Record<string, unknown>;
  install?: { docs: string; steps: string[] };
}

export interface TextGenerateRequest {
  prompt: string;
  model?: string | null;
  maxTokens?: number;
  temperature?: number;
}

export interface TextGenerateResult {
  text: string;
  model: string;
  adapter: string;
  simulated: boolean;
  latencyMs: number;
  note?: string;
  usage?: Record<string, number>;
}

export interface EmbedRequest {
  input: string[];
  model?: string | null;
}

export interface EmbedResult {
  embeddings: number[][];
  dimensions: number;
  adapter: string;
  simulated: boolean;
  latencyMs: number;
  model: string;
  note?: string;
}

export interface ClassifyRequest {
  text: string;
  datasetId: string;
  model?: string | null;
}

export interface ClassLabelScore {
  label: string;
  score: number;
}

export interface ClassifyResult {
  label: string;
  confidence: number;
  scores: ClassLabelScore[];
  adapter: string;
  simulated: boolean;
  latencyMs: number;
  model: string;
  trainingRows: number;
  note?: string;
}

/** Raised when no local runtime can serve a capability. Never replaced by fake output. */
export class RuntimeUnavailableError extends Error {
  readonly capability: Capability;
  readonly reason: string;
  readonly remediation: string[];
  readonly runtimes: RuntimeDescriptor[];

  constructor(capability: Capability, reason: string, remediation: string[], runtimes: RuntimeDescriptor[]) {
    super(reason);
    this.name = "RuntimeUnavailableError";
    this.capability = capability;
    this.reason = reason;
    this.remediation = remediation;
    this.runtimes = runtimes;
  }
}
