import { createPublicKey, verify as verifySignature } from "node:crypto";
import type { IntegrationApp } from "./contracts.ts";
import type { HandshakePayload, IntegrationView } from "./service.ts";
import { canonicalize } from "./service.ts";
import type { GatewayEnvelope } from "../gateway/gateway.ts";
import type { TextGenerateResult, EmbedResult, ClassifyResult } from "../runtimes/types.ts";

export interface BridgePublicKey {
  algorithm: "ed25519";
  keyId: string;
  publicKey: string;
}

export interface BridgeDiscovery {
  publicKey: BridgePublicKey;
  integrations: IntegrationView[];
}

export class BridgeClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "BridgeClientError";
    this.status = status;
    this.code = code;
  }
}

export interface BridgeClientOptions {
  baseUrl: string;
  token: string;
  /** Pin this value from a trusted deployment channel; never TOFU a key fetched over the same connection. */
  expectedKeyId: string;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}

/**
 * Server-side Model Cloud client. Keep the bearer token in server-side secret
 * storage and never expose this instance to browser bundles.
 */
export class TggModelCloudBridgeClient {
  private readonly baseUrl: URL;
  private readonly token: string;
  private readonly expectedKeyId: string;
  private readonly timeoutMs: number;
  private readonly fetcher: typeof fetch;

  constructor(options: BridgeClientOptions) {
    const url = new URL(options.baseUrl);
    const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !localHttp) {
      throw new BridgeClientError("Model Cloud URL must use HTTPS (HTTP is allowed only on loopback).", 0, "insecure_transport");
    }
    if (url.username || url.password || url.search || url.hash) {
      throw new BridgeClientError("Model Cloud URL must not contain credentials, query parameters, or fragments.", 0, "invalid_base_url");
    }
    if (!options.token.trim()) throw new BridgeClientError("A server-side bearer token is required.", 0, "missing_token");
    if (!/^[a-f0-9]{16}$/.test(options.expectedKeyId)) {
      throw new BridgeClientError("A trusted 16-character signing key ID must be configured.", 0, "missing_key_pin");
    }
    this.baseUrl = new URL(url.toString().replace(/\/+$/, "") + "/");
    this.token = options.token;
    this.expectedKeyId = options.expectedKeyId;
    this.timeoutMs = Math.min(Math.max(options.timeoutMs ?? 10_000, 1_000), 30_000);
    this.fetcher = options.fetcher ?? fetch;
  }

  async discover(): Promise<BridgeDiscovery> {
    const [key, inventory] = await Promise.all([
      this.request<BridgePublicKey>("/v1/integrations/public-key", "GET", false),
      this.request<{ integrations: IntegrationView[] }>("/v1/integrations", "GET", true),
    ]);
    this.assertPinnedKey(key);
    if (!Array.isArray(inventory.integrations)) {
      throw new BridgeClientError("Model Cloud returned an invalid integration inventory.", 502, "invalid_response");
    }
    return { publicKey: key, integrations: inventory.integrations };
  }

  async handshake(app: IntegrationApp): Promise<HandshakePayload> {
    const discovery = await this.discover();
    const response = await this.request<{ handshake: HandshakePayload }>(
      `/v1/integrations/${encodeURIComponent(app)}/handshake`,
      "POST",
      true,
    );
    const payload = response.handshake;
    if (!payload || payload.app !== app || payload.algorithm !== "ed25519") {
      throw new BridgeClientError("Model Cloud returned a handshake for the wrong app or algorithm.", 502, "invalid_handshake");
    }
    if (payload.keyId !== discovery.publicKey.keyId || payload.publicKey !== discovery.publicKey.publicKey) {
      throw new BridgeClientError("Handshake signing key does not match the pinned service key.", 502, "key_mismatch");
    }
    const { signature, ...unsigned } = payload;
    let valid = false;
    try {
      valid = verifySignature(
        null,
        Buffer.from(canonicalize(unsigned)),
        createPublicKey(discovery.publicKey.publicKey),
        Buffer.from(signature, "base64"),
      );
    } catch {
      valid = false;
    }
    if (!valid) throw new BridgeClientError("Model Cloud handshake signature is invalid.", 502, "invalid_signature");
    return payload;
  }

  /** Send one text-generation request. No automatic retry: POST inference is not assumed idempotent. */
  async generateText(input: { prompt: string; model?: string | null; maxTokens?: number; temperature?: number }): Promise<GatewayEnvelope<TextGenerateResult>> {
    return this.request<GatewayEnvelope<TextGenerateResult>>("/v1/text/generate", "POST", true, input);
  }

  /** Use the built-in or explicitly selected embedding runtime. */
  async embed(input: { input: string | string[]; model?: string | null }): Promise<GatewayEnvelope<EmbedResult>> {
    return this.request<GatewayEnvelope<EmbedResult>>("/v1/embeddings", "POST", true, input);
  }

  /** Classification requires an explicit registered dataset ID. */
  async classify(input: { text: string; datasetId: string; model?: string | null }): Promise<GatewayEnvelope<ClassifyResult>> {
    return this.request<GatewayEnvelope<ClassifyResult>>("/v1/classify", "POST", true, input);
  }

  private assertPinnedKey(key: BridgePublicKey): void {
    if (!key || key.algorithm !== "ed25519" || key.keyId !== this.expectedKeyId || typeof key.publicKey !== "string") {
      throw new BridgeClientError("Model Cloud signing key does not match the configured trust pin.", 502, "key_pin_mismatch");
    }
  }

  private async request<T>(pathname: string, method: "GET" | "POST", authenticated: boolean, payload?: unknown): Promise<T> {
    const url = new URL(pathname.replace(/^\/+/, ""), this.baseUrl);
    const headers: Record<string, string> = { accept: "application/json" };
    if (authenticated) headers.authorization = `Bearer ${this.token}`;
    if (method === "POST") headers["content-type"] = "application/json";
    let response: Response;
    try {
      response = await this.fetcher(url, {
        method,
        headers,
        ...(method === "POST" ? { body: JSON.stringify(payload ?? {}) } : {}),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new BridgeClientError("Model Cloud request failed or timed out.", 503, "service_unreachable");
    }
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new BridgeClientError("Model Cloud returned a non-JSON response.", 502, "invalid_response");
    }
    if (!response.ok) {
      const body = data as { error?: { code?: string; message?: string } };
      throw new BridgeClientError(
        body?.error?.message ?? "Model Cloud rejected the bridge request.",
        response.status,
        body?.error?.code ?? "upstream_error",
      );
    }
    return data as T;
  }
}
