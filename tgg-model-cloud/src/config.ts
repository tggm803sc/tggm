import path from "node:path";

export interface Config {
  /** HTTP port to bind. */
  port: number;
  /** Interface to bind. 0.0.0.0 keeps Cloud preview reachable. */
  host: string;
  /** Root for the registry, jobs, deployments, audit log and auth state. */
  dataDir: string;
  /** Directory served as the Model Lab UI. */
  webDir: string;
  /** Directories scanned for locally installed model files. Never auto-downloaded. */
  modelDirs: string[];
  /** Local Ollama endpoint. Probed, never assumed. */
  ollamaUrl: string;
  /** Optional llama.cpp server binary discovered on PATH or via env. */
  llamaCppBin: string | null;
  /** Explicit opt-in provider config. Empty by default: zero external inference. */
  providerConfigPath: string;
  /** Hard cap for a single uploaded artifact. */
  maxUploadBytes: number;
  /** Hard cap for a dataset artifact. */
  maxDatasetBytes: number;
  /** Simulated output stays off unless an operator flips this flag. */
  enableSimulated: boolean;
  /** Require a bearer token for all /v1 endpoints. Off only for isolated local demos. */
  authRequired: boolean;
  /** Optional strict Host allowlist (Cloud preview hostname etc). */
  allowedHosts: string[];
  logLevel: string;
  /** Directory of the running service, used to resolve relative defaults. */
  cwd: string;
}

export interface ConfigOverrides extends Partial<Config> {
  env?: NodeJS.ProcessEnv;
}

function intFrom(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function boolFrom(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

export function loadConfig(overrides: ConfigOverrides = {}): Config {
  const env = overrides.env ?? process.env;
  const cwd = process.cwd();
  const dataDir = path.resolve(cwd, env.TGG_DATA_DIR ?? "data");
  const modelDirs = (env.TGG_MODEL_DIRS ?? path.join(dataDir, "local-models"))
    .split(path.delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => path.resolve(cwd, entry));

  const config: Config = {
    port: intFrom(env.PORT ?? env.TGG_PORT, 3004),
    host: env.TGG_HOST ?? "0.0.0.0",
    dataDir,
    webDir: path.resolve(cwd, env.TGG_WEB_DIR ?? "web"),
    modelDirs,
    ollamaUrl: (env.TGG_OLLAMA_URL ?? "http://127.0.0.1:11434").replace(/\/+$/, ""),
    llamaCppBin: env.TGG_LLAMACPP_BIN ?? null,
    providerConfigPath: path.resolve(cwd, env.TGG_PROVIDER_CONFIG ?? path.join(dataDir, "providers.json")),
    maxUploadBytes: intFrom(env.TGG_MAX_UPLOAD_BYTES, 2 * 1024 * 1024 * 1024),
    maxDatasetBytes: intFrom(env.TGG_MAX_DATASET_BYTES, 64 * 1024 * 1024),
    enableSimulated: boolFrom(env.TGG_ENABLE_SIMULATED, false),
    authRequired: boolFrom(env.TGG_AUTH_REQUIRED, true),
    allowedHosts: (env.TGG_ALLOWED_HOSTS ?? "")
      .split(",")
      .map((host) => host.trim())
      .filter(Boolean),
    logLevel: env.TGG_LOG_LEVEL ?? "info",
    cwd,
  };

  return { ...config, ...overrides, env: undefined } as Config;
}
