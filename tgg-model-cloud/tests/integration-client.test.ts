import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import { canonicalize } from "../src/integrations/service.ts";
import { TggModelCloudBridgeClient, BridgeClientError } from "../src/integrations/client.ts";

const keyPair = generateKeyPairSync("ed25519");
const publicKey = keyPair.publicKey.export({ type: "spki", format: "pem" }).toString();
const { createHash } = await import("node:crypto");
const keyId = createHash("sha256").update(publicKey).digest("hex").slice(0, 16);

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

test("bridge client pins the service key and verifies the signed app handshake", async () => {
  const unsigned = {
    app: "tgg-world" as const,
    contract: {
      app: "tgg-world" as const,
      name: "TGG World",
      contractVersion: "1.0.0",
      description: "test",
      requiredCapabilities: ["text.embed"],
      scopes: ["registry:read"],
      endpoints: [],
    },
    availability: { mode: "partial" as const, readyCapabilities: 1, totalCapabilities: 2, capabilities: [] },
    issuedAt: "2026-12-05T00:00:00.000Z",
    algorithm: "ed25519" as const,
    keyId,
    publicKey,
    note: "partial",
  };
  const signature = sign(null, Buffer.from(canonicalize(unsigned)), keyPair.privateKey).toString("base64");
  const calls: Array<{ url: string; authorization?: string }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, authorization: new Headers(init?.headers).get("authorization") ?? undefined });
    if (url.endsWith("/v1/integrations/public-key")) return response({ algorithm: "ed25519", keyId, publicKey });
    if (url.endsWith("/v1/integrations")) return response({ integrations: [] });
    if (url.endsWith("/v1/integrations/tgg-world/handshake")) return response({ handshake: { ...unsigned, signature } });
    return response({ error: { code: "not_found", message: "not found" } }, 404);
  };
  const client = new TggModelCloudBridgeClient({
    baseUrl: "https://model-cloud.example/",
    token: "server-side-test-token",
    expectedKeyId: keyId,
    fetcher,
  });
  const handshake = await client.handshake("tgg-world");
  assert.equal(handshake.app, "tgg-world");
  assert.equal(calls.length, 3);
  assert.equal(calls[0].authorization, undefined);
  assert.equal(calls[1].authorization, "Bearer server-side-test-token");
  assert.equal(calls[2].authorization, "Bearer server-side-test-token");
});

test("bridge client rejects an unpinned key and unsafe non-loopback HTTP", async () => {
  assert.throws(
    () => new TggModelCloudBridgeClient({
      baseUrl: "http://model-cloud.example",
      token: "token",
      expectedKeyId: keyId,
    }),
    (error: unknown) => error instanceof BridgeClientError && error.code === "insecure_transport",
  );
  const client = new TggModelCloudBridgeClient({
    baseUrl: "https://model-cloud.example",
    token: "token",
    expectedKeyId: "0000000000000000",
    fetcher: async () => response({ algorithm: "ed25519", keyId, publicKey }),
  });
  await assert.rejects(client.discover(), (error: unknown) =>
    error instanceof BridgeClientError && error.code === "key_pin_mismatch",
  );
});

test("bridge client refuses tampered handshake signatures", async () => {
  const unsigned = {
    app: "tgg-os" as const,
    contract: { app: "tgg-os" as const, name: "TGG OS", contractVersion: "1.0.0", description: "", requiredCapabilities: [], scopes: [], endpoints: [] },
    availability: { mode: "ready" as const, readyCapabilities: 0, totalCapabilities: 0, capabilities: [] },
    issuedAt: "2026-12-05T00:00:00.000Z",
    algorithm: "ed25519" as const,
    keyId,
    publicKey,
    note: "ready",
  };
  const signature = sign(null, Buffer.from(canonicalize(unsigned)), keyPair.privateKey).toString("base64");
  const fetcher: typeof fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/v1/integrations/public-key")) return response({ algorithm: "ed25519", keyId, publicKey });
    if (url.endsWith("/v1/integrations")) return response({ integrations: [] });
    return response({ handshake: { ...unsigned, note: "tampered", signature } });
  };
  const client = new TggModelCloudBridgeClient({ baseUrl: "https://model-cloud.example", token: "token", expectedKeyId: keyId, fetcher });
  await assert.rejects(client.handshake("tgg-os"), (error: unknown) =>
    error instanceof BridgeClientError && error.code === "invalid_signature",
  );
});

test("capability requests send typed JSON bodies once with server-side bearer auth", async () => {
  const calls: Array<{ url: string; body: string; authorization?: string }> = [];
  const fetcher: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      body: String(init?.body ?? ""),
      authorization: new Headers(init?.headers).get("authorization") ?? undefined,
    });
    return response({ requestId: "req_test", capability: "text.generate", output: { text: "ok" } });
  };
  const client = new TggModelCloudBridgeClient({
    baseUrl: "https://model-cloud.example",
    token: "server-only",
    expectedKeyId: keyId,
    fetcher,
  });
  await client.generateText({ prompt: "Create an original mission", model: "local-text@1", maxTokens: 128 });
  await client.embed({ input: ["approved lore", "mission notes"] });
  await client.classify({ text: "bug report", datasetId: "approved-labels" });
  assert.deepEqual(calls.map((call) => call.url), [
    "https://model-cloud.example/v1/text/generate",
    "https://model-cloud.example/v1/embeddings",
    "https://model-cloud.example/v1/classify",
  ]);
  assert.deepEqual(calls.map((call) => JSON.parse(call.body)), [
    { prompt: "Create an original mission", model: "local-text@1", maxTokens: 128 },
    { input: ["approved lore", "mission notes"] },
    { text: "bug report", datasetId: "approved-labels" },
  ]);
  assert.ok(calls.every((call) => call.authorization === "Bearer server-only"));
});
