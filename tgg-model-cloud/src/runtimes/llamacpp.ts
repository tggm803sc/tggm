import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { constants as fsConstants, promises as fs } from "node:fs";
import { nowIso } from "../core/fsx.ts";
import type { Capability } from "../registry/types.ts";
import type { RuntimeDescriptor, TextGenerateRequest, TextGenerateResult } from "./types.ts";
import { RuntimeUnavailableError } from "./types.ts";

export interface LlamaCandidate {
  ref: string;
  path: string;
  filename: string;
}

export interface LlamaCppOptions {
  bin: string | null;
  candidates: () => Promise<LlamaCandidate[]>;
}

const BINARY_NAMES = ["llama-server", "llama-server.exe"];

async function isExecutable(candidate: string): Promise<boolean> {
  try {
    await fs.access(candidate, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function findOnPath(names: string[]): Promise<string | null> {
  const dirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (await isExecutable(full)) return full;
    }
  }
  return null;
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => (port ? resolve(port) : reject(new Error("could not allocate a port"))));
    });
    server.on("error", reject);
  });
}

/**
 * llama.cpp adapter. Detection is real (env override or PATH). The managed
 * server starts only when an operator explicitly selects a registered GGUF
 * artifact; nothing is downloaded.
 */
export class LlamaCppRuntime {
  readonly id = "llamacpp";
  readonly label = "llama.cpp (local, managed server)";
  readonly capabilities: Capability[] = ["text.generate"];
  private readonly options: LlamaCppOptions;
  private child: ChildProcess | null = null;
  private baseUrl: string | null = null;
  private loadedModelPath: string | null = null;
  private lastError: string | null = null;
  private starting: Promise<string> | null = null;

  constructor(options: LlamaCppOptions) {
    this.options = options;
  }

  async detectBinary(): Promise<string | null> {
    if (this.options.bin && (await isExecutable(this.options.bin))) return this.options.bin;
    return findOnPath(BINARY_NAMES);
  }

  async probe(): Promise<RuntimeDescriptor> {
    const checkedAt = nowIso();
    const binary = await this.detectBinary();
    const candidates = await this.options.candidates().catch(() => []);
    if (!binary) {
      return {
        id: this.id,
        label: this.label,
        status: "awaiting-infrastructure",
        capabilities: this.capabilities,
        reason: "No llama-server binary found on PATH or via TGG_LLAMACPP_BIN.",
        checkedAt,
        models: candidates.map((candidate) => candidate.ref),
        detail: { running: false, registeredGgufArtifacts: candidates.length },
        install: {
          docs: "https://github.com/ggml-org/llama.cpp",
          steps: [
            "Build or install llama.cpp so that `llama-server` is on PATH.",
            "Set TGG_LLAMACPP_BIN to the absolute binary path if it lives elsewhere.",
            "Place a GGUF file in a configured model directory — Model Cloud never downloads weights.",
            "Discover and import that artifact in the Model Lab, then select it for generation.",
          ],
        },
      };
    }
    if (candidates.length === 0) {
      return {
        id: this.id,
        label: this.label,
        status: "awaiting-infrastructure",
        capabilities: this.capabilities,
        reason: "llama-server found, but no GGUF artifact is registered. Discovery is explicit: nothing is downloaded.",
        checkedAt,
        models: [],
        detail: { binary, running: Boolean(this.child) },
        install: {
          docs: "https://github.com/ggml-org/llama.cpp",
          steps: ["Place a GGUF file in a directory listed by TGG_MODEL_DIRS.", "Use GET /v1/registry/discover and import it explicitly."],
        },
      };
    }
    return {
      id: this.id,
      label: this.label,
      status: "available",
      capabilities: this.capabilities,
      reason: `llama-server detected at ${binary}; ${candidates.length} GGUF artifact${candidates.length === 1 ? "" : "s"} registered.`,
      checkedAt,
      models: candidates.map((candidate) => candidate.ref),
      detail: {
        binary,
        running: Boolean(this.child),
        baseUrl: this.baseUrl,
        loadedModel: this.loadedModelPath,
        lastError: this.lastError,
      },
    };
  }

  async generate(request: TextGenerateRequest, candidate?: LlamaCandidate | null): Promise<TextGenerateResult> {
    const started = Date.now();
    const target = candidate ?? (await this.options.candidates())[0];
    if (!target) {
      throw new RuntimeUnavailableError("text.generate", "No GGUF artifact registered for llama.cpp", ["Import a GGUF file into the registry first"], [await this.probe()]);
    }
    const baseUrl = await this.ensureServer(target.path);
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/completion`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          prompt: request.prompt,
          n_predict: request.maxTokens ?? 256,
          temperature: request.temperature ?? 0.2,
          stream: false,
        }),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (error) {
      throw new RuntimeUnavailableError("text.generate", `llama.cpp request failed: ${(error as Error).message}`, ["Check the managed server log"], [await this.probe()]);
    }
    if (!response.ok) {
      throw new RuntimeUnavailableError("text.generate", `llama.cpp returned HTTP ${response.status}`, ["Verify the GGUF artifact matches the llama.cpp build"], [await this.probe()]);
    }
    const payload = (await response.json()) as { content?: string; tokens_predicted?: number; tokens_evaluated?: number };
    return {
      text: payload.content ?? "",
      model: target.ref,
      adapter: this.id,
      simulated: false,
      latencyMs: Date.now() - started,
      usage: {
        completionTokens: payload.tokens_predicted ?? 0,
        promptTokens: payload.tokens_evaluated ?? 0,
      },
    };
  }

  private async ensureServer(modelPath: string): Promise<string> {
    if (this.child && this.baseUrl && this.loadedModelPath === modelPath) return this.baseUrl;
    if (this.starting) return this.starting;
    this.starting = this.startServer(modelPath).finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  private async startServer(modelPath: string): Promise<string> {
    const binary = await this.detectBinary();
    if (!binary) throw new RuntimeUnavailableError("text.generate", "llama-server binary is not installed", ["Install llama.cpp and re-probe"], [await this.probe()]);
    await this.stop();
    const port = await freePort();
    const child = spawn(binary, ["-m", modelPath, "--host", "127.0.0.1", "--port", String(port), "-c", "2048"], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    this.child = child;
    this.loadedModelPath = modelPath;
    this.baseUrl = `http://127.0.0.1:${port}`;
    this.lastError = null;

    child.stderr?.on("data", (chunk: Buffer) => {
      this.lastError = chunk.toString("utf8").slice(-2000);
    });
    child.on("exit", () => {
      this.child = null;
      this.baseUrl = null;
      this.loadedModelPath = null;
    });

    const healthUrl = `${this.baseUrl}/health`;
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (!this.child) {
        throw new RuntimeUnavailableError("text.generate", `llama-server exited during start: ${this.lastError ?? "no output"}`, ["Inspect the binary and model file"], [await this.probe()]);
      }
      try {
        const response = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) });
        if (response.ok) return this.baseUrl;
      } catch {
        // still booting
      }
      await new Promise((resolve) => setTimeout(resolve, 750));
    }
    await this.stop();
    throw new RuntimeUnavailableError("text.generate", "llama-server did not become healthy within 90s", ["Try loading the model manually to inspect the error"], [await this.probe()]);
  }

  async stop(): Promise<void> {
    const child = this.child;
    this.child = null;
    this.baseUrl = null;
    this.loadedModelPath = null;
    if (!child || child.killed) return;
    child.kill("SIGTERM");
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (!child.killed) child.kill("SIGKILL");
        resolve(null);
      }, 3000);
      child.once("exit", () => {
        clearTimeout(timer);
        resolve(null);
      });
    });
  }
}
