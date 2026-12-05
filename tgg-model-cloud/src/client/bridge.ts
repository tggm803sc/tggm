import type { Capability } from "../registry/types.ts";

/**
 * Thin client for TGG Model Cloud.
 *
 * This is the Universal AI Bridge contract: a consumer names a capability and
 * an input, and Model Cloud resolves the runtime or refuses with
 * `awaiting_infrastructure`. The client keeps no model list of its own, so
 * there is never a second registry to drift.
 *
 * Dependency-free: uses the platform `fetch` and the `AbortSignal` timeout.
 */

export interface ModelCloudClientOptions {
  /** Base origin of the Model Cloud service, e.g. `http://127.0.0.1:3004`. */
  baseUrl: string;
  /** Bearer token minted by the Model Cloud admin. Never logged by this client. */
  token: string;
  /** Injectable for tests or non-standard runtimes. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface RuntimeReadiness {
  id: string;
  status: string;
  reason: string;
}

export interface ReadyModel {
  ref: string;
  model: string;
  version: string;
  adapter: string;
}

export interface CapabilityReadiness {
  capability: Capability;
  available: boolean;
  runtimes: RuntimeReadiness[];
  readyModels: ReadyModel[];
}

export interface InferenceEnvelope<TOutput = unknown> {
  requestId: string;
  capability: Capability;
  createdAt: string;
  model: string | null;
  runtimeModel: string | null;
  adapter: string;
  simulated: boolean;
  latencyMs: number;
  output: TOutput;
  note?: string;
  usage?: Record<string, number>;
}

export interface TextOutput {
  text: string;
  model: string;
  adapter: string;
  simulated: boolean;
  latencyMs: number;
  note?: string;
  usage?: Record<string, number>;
}

export interface EmbedOutput {
  embeddings: number[][];
  dimensions: number;
  adapter: string;
  simulated: boolean;
  latencyMs: number;
  model: string;
  note?: string;
}

export interface ClassifyOutput {
  label: string;
  confidence: number;
  scores: Array<{ label: string; score: number }>;
  adapter: string;
  simulated: boolean;
  latencyMs: number;
  model: string;
  trainingRows: number;
  note?: string;
}

/** A transport or API failure. `code` mirrors the server error code. */
export class ModelCloudError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly requestId: string | null;

  constructor(status: number, code: string, message: string, details?: unknown, requestId?: string | null) {
    super(message);
    this.name = "ModelCloudError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId ?? null;
  }
}

export interface ModelCloudClient {
  /** Per-capability readiness from the service, including versions it can serve. */
  capabilities(): Promise<CapabilityReadiness[]>;
  /** First registered version the service reports ready for a capability, or null. */
  selectModel(capability: Capability): Promise<string | null>;
  /** Capability-based inference. Throws ModelCloudError on refusal. */
  infer<TOutput = unknown>(request: {
    capability: Capability;
    model?: string | null;
    input: Record<string, unknown>;
  }): Promise<InferenceEnvelope<TOutput>>;
  generateText(
    prompt: string,
    options?: { model?: string | null; maxTokens?: number; temperature?: number },
  ): Promise<InferenceEnvelope<TextOutput>>;
  embed(input: string | string[], options?: { model?: string | null }): Promise<InferenceEnvelope<EmbedOutput>>;
  classify(
    text: string,
    datasetId: string,
    options?: { model?: string | null },
  ): Promise<InferenceEnvelope<ClassifyOutput>>;
}

export function createModelCloudClient(options: ModelCloudClientOptions): ModelCloudClient {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;

  async function request<T>(path: string, init: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${options.token}`,
          ...(init.body ? { "content-type": "application/json" } : {}),
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new ModelCloudError(
        0,
        "network_error",
        `Could not reach TGG Model Cloud at ${baseUrl}: ${(error as Error).message}`,
      );
    }

    const text = await response.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
    const payload = body as { error?: { code?: string; message?: string; details?: unknown }; requestId?: string } | null;
    if (!response.ok) {
      const error = payload?.error ?? {};
      throw new ModelCloudError(
        response.status,
        error.code ?? "http_error",
        error.message ?? `TGG Model Cloud returned HTTP ${response.status}`,
        error.details,
        payload?.requestId,
      );
    }
    return body as T;
  }

  return {
    async capabilities() {
      const body = await request<{ capabilities: CapabilityReadiness[] }>("/v1/infer/capabilities", {
        method: "GET",
      });
      return body.capabilities;
    },

    async selectModel(capability) {
      const entries = await this.capabilities();
      const entry = entries.find((candidate) => candidate.capability === capability);
      return entry?.readyModels[0]?.ref ?? null;
    },

    infer<TOutput = unknown>(requestBody: {
      capability: Capability;
      model?: string | null;
      input: Record<string, unknown>;
    }) {
      return request<InferenceEnvelope<TOutput>>("/v1/infer", {
        method: "POST",
        body: JSON.stringify({
          capability: requestBody.capability,
          model: requestBody.model ?? null,
          input: requestBody.input,
        }),
      });
    },

    generateText(prompt, requestOptions = {}) {
      return this.infer<TextOutput>({
        capability: "text.generate",
        model: requestOptions.model ?? null,
        input: {
          prompt,
          maxTokens: requestOptions.maxTokens,
          temperature: requestOptions.temperature,
        },
      });
    },

    embed(input, requestOptions = {}) {
      return this.infer<EmbedOutput>({
        capability: "text.embed",
        model: requestOptions.model ?? null,
        input: { input: Array.isArray(input) ? input : [input] },
      });
    },

    classify(text, datasetId, requestOptions = {}) {
      return this.infer<ClassifyOutput>({
        capability: "text.classify",
        model: requestOptions.model ?? null,
        input: { text, datasetId },
      });
    },
  };
}
