import { promises as fs } from "node:fs";
import { nowIso } from "../core/fsx.ts";
import type { Capability } from "../registry/types.ts";
import type { EmbedResult, RuntimeDescriptor, TextGenerateRequest, TextGenerateResult } from "./types.ts";
import { RuntimeUnavailableError } from "./types.ts";

export interface ProviderEntry {
  id: string;
  label?: string;
  baseUrl: string;
  apiKeyEnv: string;
  models: string[];
  capabilities: Capability[];
  enabled: boolean;
}

export interface ProviderConfig {
  providers: ProviderEntry[];
}

export const EMPTY_PROVIDER_CONFIG: ProviderConfig = { providers: [] };

/**
 * Read the explicit opt-in provider configuration. A missing file means zero
 * external providers. Nothing here is contacted until an entry is enabled,
 * its key env var is present, and a request explicitly routes to it.
 */
export async function loadProviderConfig(file: string): Promise<ProviderConfig> {
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw) as ProviderConfig;
    if (!parsed || !Array.isArray(parsed.providers)) return { providers: [] };
    return {
      providers: parsed.providers
        .filter((entry) => entry && typeof entry.id === "string" && typeof entry.baseUrl === "string")
        .map((entry) => ({
          id: entry.id,
          label: entry.label ?? entry.id,
          baseUrl: entry.baseUrl.replace(/\/+$/, ""),
          apiKeyEnv: entry.apiKeyEnv ?? "",
          models: Array.isArray(entry.models) ? entry.models : [],
          capabilities: Array.isArray(entry.capabilities) ? entry.capabilities : ["text.generate"],
          enabled: entry.enabled === true,
        })),
    };
  } catch {
    return { providers: [] };
  }
}

export class ExternalProviderRuntime {
  private readonly entry: ProviderEntry;
  private readonly env: NodeJS.ProcessEnv;
  private readonly enabled: boolean;

  constructor(entry: ProviderEntry, env: NodeJS.ProcessEnv = process.env) {
    this.entry = entry;
    this.env = env;
    this.enabled = entry.enabled && Boolean(entry.apiKeyEnv && env[entry.apiKeyEnv]);
  }

  get id(): string {
    return `external:${this.entry.id}`;
  }

  probe(): RuntimeDescriptor {
    const checkedAt = nowIso();
    if (!this.entry.enabled) {
      return {
        id: this.id,
        label: this.entry.label ?? this.entry.id,
        status: "disabled",
        capabilities: this.entry.capabilities,
        reason: "Provider is present in providers.json but disabled. External inference requires explicit opt-in.",
        checkedAt,
      };
    }
    if (!this.entry.apiKeyEnv || !this.env[this.entry.apiKeyEnv]) {
      return {
        id: this.id,
        label: this.entry.label ?? this.entry.id,
        status: "disabled",
        capabilities: this.entry.capabilities,
        reason: `Provider is enabled but its key env var (${this.entry.apiKeyEnv || "none"}) is not set.`,
        checkedAt,
      };
    }
    return {
      id: this.id,
      label: this.entry.label ?? this.entry.id,
      status: "available",
      capabilities: this.entry.capabilities,
      reason: "Explicitly configured external provider. Requests only reach it when routed by an operator.",
      checkedAt,
      models: this.entry.models,
      detail: { baseUrl: this.entry.baseUrl },
    };
  }

  async generate(request: TextGenerateRequest, runtimeModel?: string | null): Promise<TextGenerateResult> {
    if (!this.enabled) throw new RuntimeUnavailableError("text.generate", "External provider is not enabled", ["Enable it in providers.json and set its API key env var"], [this.probe()]);
    const key = this.env[this.entry.apiKeyEnv];
    const model = runtimeModel ?? request.model ?? this.entry.models[0];
    if (!key) throw new RuntimeUnavailableError("text.generate", "External provider key missing", ["Set the configured env var on the server, never in the repo"], [this.probe()]);
    if (!model) throw new RuntimeUnavailableError("text.generate", "External provider has no model", ["List a model in providers.json"], [this.probe()]);
    const started = Date.now();
    const response = await fetch(`${this.entry.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: request.prompt }],
        max_tokens: request.maxTokens ?? 256,
        temperature: request.temperature ?? 0.2,
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
      throw new RuntimeUnavailableError("text.generate", `Provider returned HTTP ${response.status}`, ["Verify the provider endpoint, model and key"], [this.probe()]);
    }
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }>; usage?: Record<string, number> };
    return {
      text: payload.choices?.[0]?.message?.content ?? "",
      model,
      adapter: this.id,
      simulated: false,
      latencyMs: Date.now() - started,
      usage: payload.usage,
    };
  }

  async embed(): Promise<EmbedResult> {
    throw new RuntimeUnavailableError("text.embed", "External embeddings are not wired for this provider", ["Use the built-in lexical embedding or a local neural runtime"], [this.probe()]);
  }
}
