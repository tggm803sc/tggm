import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createApp } from "../src/app.ts";
import type { AppContext } from "../src/app.ts";
import { startServer } from "../src/server.ts";
import type { RunningServer } from "../src/server.ts";

export interface Harness {
  app: AppContext;
  dir: string;
  token: string;
  server: RunningServer;
  call: (
    method: string,
    apiPath: string,
    options?: { token?: string | null; json?: unknown; body?: string | Uint8Array; headers?: Record<string, string> },
  ) => Promise<{ status: number; data: any }>;
  cleanup: () => Promise<void>;
}

export interface HarnessOptions {
  enableSimulated?: boolean;
  modelDirs?: string[];
  authRequired?: boolean;
  ollamaUrl?: string;
}

export async function makeHarness(options: HarnessOptions = {}): Promise<Harness> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "tgg-model-cloud-"));
  const app = createApp({
    dataDir: dir,
    providerConfigPath: path.join(dir, "providers.json"),
    port: 0,
    host: "127.0.0.1",
    authRequired: options.authRequired ?? true,
    enableSimulated: options.enableSimulated ?? false,
    modelDirs: options.modelDirs ?? [path.join(dir, "local-models")],
    ...(options.ollamaUrl ? { ollamaUrl: options.ollamaUrl } : {}),
    logLevel: "error",
  });
  await app.init();
  const token = app.bootstrapToken ?? (await app.auth.readBootstrapToken());
  if (!token) throw new Error("harness could not obtain a bootstrap token");
  const server = await startServer(app, { port: 0, host: "127.0.0.1" });

  const call: Harness["call"] = async (method, apiPath, callOptions = {}) => {
    const headers: Record<string, string> = { ...(callOptions.headers ?? {}) };
    if (callOptions.token !== null) headers.authorization = `Bearer ${callOptions.token ?? token}`;
    let body: string | Uint8Array | undefined;
    if (callOptions.json !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(callOptions.json);
    } else {
      body = callOptions.body;
    }
    const response = await fetch(`${server.url}${apiPath}`, { method, headers, body: body as never });
    const text = await response.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    return { status: response.status, data };
  };

  return {
    app,
    dir,
    token,
    server,
    call,
    cleanup: async () => {
      await server.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}
