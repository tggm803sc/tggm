import type { Capability } from "../registry/types.ts";
import { nowIso } from "../core/fsx.ts";
import type { EmbedResult, RuntimeDescriptor, TextGenerateRequest, TextGenerateResult } from "./types.ts";
import { RuntimeUnavailableError } from "./types.ts";

interface OllamaTagsResponse {
  models?: Array<{ name?: string; model?: string; size?: number; modified_at?: string }>;
}

interface LoadedOllamaModel {
  name: string;
  memoryBytes: number | null;
  vramBytes: number | null;
}

function measuredBytes(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export class OllamaRuntime {
  readonly id = "ollama";
  readonly label = "Ollama (local)";
  readonly capabilities: Capability[] = ["text.generate", "text.embed"];
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(baseUrl: string, timeoutMs = 1500) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
  }

  async probe(): Promise<RuntimeDescriptor> {
    const checkedAt = nowIso();
    try {
      const resources = this.probeResources();
      const response = await fetch(`${this.baseUrl}/api/tags`, { signal: AbortSignal.timeout(this.timeoutMs) });
      if (!response.ok) {
        return {
          id: this.id,
          label: this.label,
          status: "error",
          capabilities: this.capabilities,
          reason: `Ollama answered HTTP ${response.status} at ${this.baseUrl}`,
          checkedAt,
          detail: { baseUrl: this.baseUrl },
        };
      }
      const payload = (await response.json()) as OllamaTagsResponse;
      const models = (payload.models ?? [])
        .map((model) => model.name ?? model.model ?? "")
        .filter(Boolean);
      return {
        id: this.id,
        label: this.label,
        status: "available",
        capabilities: this.capabilities,
        reason: `Ollama reachable at ${this.baseUrl}; ${models.length} model${models.length === 1 ? "" : "s"} installed`,
        checkedAt,
        models,
        detail: { baseUrl: this.baseUrl, loadedModels: await resources },
      };
    } catch (error) {
      return {
        id: this.id,
        label: this.label,
        status: "awaiting-infrastructure",
        capabilities: this.capabilities,
        reason: `No Ollama server reachable at ${this.baseUrl}. Start Ollama or point TGG_OLLAMA_URL at it.`,
        checkedAt,
        detail: { baseUrl: this.baseUrl, error: (error as Error).message },
        install: {
          docs: "https://ollama.com/download",
          steps: [
            "Install Ollama on the machine that hosts this gateway.",
            "Run `ollama serve` (or start the desktop app).",
            "Pull a model explicitly, e.g. `ollama pull llama3.2` — Model Cloud never downloads models for you.",
            "Set TGG_OLLAMA_URL if it is not http://127.0.0.1:11434, then re-run the runtime probe.",
          ],
        },
      };
    }
  }

  private async probeResources(): Promise<LoadedOllamaModel[] | null> {
    try {
      const response = await fetch(`${this.baseUrl}/api/ps`, { signal: AbortSignal.timeout(this.timeoutMs) });
      if (!response.ok) return null;
      const payload = await response.json() as { models?: Array<{ name?: unknown; model?: unknown; size?: unknown; size_vram?: unknown }> };
      if (!Array.isArray(payload.models)) return null;
      const loaded: LoadedOllamaModel[] = [];
      for (const entry of payload.models.slice(0, 50)) {
        const name = entry?.name ?? entry?.model;
        if (typeof name !== "string" || !name) continue;
        loaded.push({ name, memoryBytes: measuredBytes(entry.size), vramBytes: measuredBytes(entry.size_vram) });
      }
      return loaded;
    } catch {
      return null;
    }
  }

  async generate(request: TextGenerateRequest, runtimeModel?: string | null): Promise<TextGenerateResult> {
    const model = runtimeModel ?? request.model;
    if (!model) {
      throw new RuntimeUnavailableError("text.generate", "No Ollama model selected", ["Pass `model` or register a version with runtimeModel set"], [await this.probe()]);
    }
    const started = Date.now();
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/api/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model,
          prompt: request.prompt,
          stream: false,
          options: {
            num_predict: request.maxTokens ?? 256,
            temperature: request.temperature ?? 0.2,
          },
        }),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (error) {
      throw new RuntimeUnavailableError("text.generate", `Ollama request failed: ${(error as Error).message}`, ["Confirm `ollama serve` is running and the model is pulled"], [await this.probe()]);
    }
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new RuntimeUnavailableError(
        "text.generate",
        `Ollama returned HTTP ${response.status}${body ? `: ${body.slice(0, 300)}` : ""}`,
        [`Run \`ollama pull ${model}\``],
        [await this.probe()],
      );
    }
    const payload = (await response.json()) as { response?: string; eval_count?: number; prompt_eval_count?: number; model?: string };
    return {
      text: payload.response ?? "",
      model: payload.model ?? model,
      adapter: this.id,
      simulated: false,
      latencyMs: Date.now() - started,
      usage: {
        completionTokens: payload.eval_count ?? 0,
        promptTokens: payload.prompt_eval_count ?? 0,
      },
    };
  }

  async embed(input: string[], runtimeModel?: string | null): Promise<EmbedResult> {
    if (!runtimeModel) {
      throw new RuntimeUnavailableError("text.embed", "No Ollama embedding model selected", ["Register an embedding version with runtimeModel set"], [await this.probe()]);
    }
    const started = Date.now();
    const embeddings: number[][] = [];
    for (const text of input) {
      const response = await fetch(`${this.baseUrl}/api/embeddings`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: runtimeModel, prompt: text }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) {
        throw new RuntimeUnavailableError("text.embed", `Ollama embeddings returned HTTP ${response.status}`, [`Run \`ollama pull ${runtimeModel}\``], [await this.probe()]);
      }
      const payload = (await response.json()) as { embedding?: number[] };
      embeddings.push(Array.isArray(payload.embedding) ? payload.embedding : []);
    }
    return {
      embeddings,
      dimensions: embeddings[0]?.length ?? 0,
      adapter: this.id,
      simulated: false,
      latencyMs: Date.now() - started,
      model: runtimeModel,
    };
  }
}
