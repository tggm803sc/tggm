import assert from "node:assert/strict";
import { test } from "node:test";
import type { HandshakePayload } from "../src/integrations/service.ts";
import {
  CapabilityUnavailableError,
  createAutopilotBridgeAdapter,
  createFilmProductionSupervisorBridgeAdapter,
  createConceptDesignerSupervisorBridgeAdapter,
  createGameProductionSupervisorBridgeAdapter,
  createGameConceptDesignerSupervisorBridgeAdapter,
  createConnectBridgeAdapter,
  createGraphicsStudioBridgeAdapter,
  createSoundStudioBridgeAdapter,
  createTggOsBridgeAdapter,
  createTggWorldBridgeAdapter,
  createVfxSupervisorBridgeAdapter,
} from "../src/integrations/adapters.ts";

const apps = [
  createTggWorldBridgeAdapter,
  createGraphicsStudioBridgeAdapter,
  createVfxSupervisorBridgeAdapter,
  createSoundStudioBridgeAdapter,
  createTggOsBridgeAdapter,
  createConnectBridgeAdapter,
  createAutopilotBridgeAdapter,
  createFilmProductionSupervisorBridgeAdapter,
  createConceptDesignerSupervisorBridgeAdapter,
  createGameProductionSupervisorBridgeAdapter,
  createGameConceptDesignerSupervisorBridgeAdapter,
] as const;

function handshake(app: HandshakePayload["app"], ready = false): HandshakePayload {
  const capabilities = [
    "text.generate", "text.embed", "text.classify", "image.generate",
    "audio.transcribe", "multimodal.understand",
  ] as const;
  const entries = capabilities.map((capability) => ({
    capability,
    required: true,
    ready: ready && capability === "text.generate",
    runtimes: [],
    registeredModels: 0,
    reason: ready && capability === "text.generate" ? "Served by test runtime." : "No runtime advertises this capability.",
  }));
  const availability = {
    mode: ready ? "partial" as const : "awaiting-infrastructure" as const,
    readyCapabilities: ready ? 1 : 0,
    totalCapabilities: entries.length,
    capabilities: entries,
  };
  return {
    app,
    contract: {
      app, name: app, contractVersion: "1.0.0", description: "test",
      requiredCapabilities: entries.map((entry) => entry.capability),
      scopes: ["inference:text", "inference:embeddings", "inference:classification", "inference:image", "inference:multimodal", "inference:audio"], endpoints: [],
    },
    availability,
    issuedAt: "2026-12-05T00:00:00.000Z",
    algorithm: "ed25519",
    keyId: "0123456789abcdef",
    publicKey: "test-public-key",
    signature: "test-signature",
    note: ready ? "partial" : "awaiting-infrastructure",
  };
}

test("all eleven thin adapters target the canonical app contracts", async () => {
  const seen: string[] = [];
  const client = { handshake: async (app: HandshakePayload["app"]) => { seen.push(app); return handshake(app); } };
  const adapters = apps.map((factory) => factory(client as never));
  const health = await Promise.all(adapters.map((adapter) => adapter.health()));
  assert.deepEqual(seen, ["tgg-world", "graphics-studio", "vfx-supervisor", "sound-studio", "tgg-os", "connect", "autopilot", "film-production-supervisor", "concept-designer-supervisor", "game-production-supervisor", "game-concept-designer-supervisor"]);
  assert.equal(health.length, 11);
  assert.ok(health.every((item) => item.handshakeVerified && item.mode === "awaiting-infrastructure"));
});

test("health separates signed identity from unavailable inference", async () => {
  const adapter = createTggWorldBridgeAdapter({
    handshake: async (app: HandshakePayload["app"]) => handshake(app, true),
  } as never);
  const health = await adapter.health();
  assert.equal(health.handshakeVerified, true);
  assert.equal(health.mode, "partial");
  assert.equal(await adapter.isCapabilityReady("text.generate"), true);
  assert.equal(await adapter.isCapabilityReady("text.embed"), false);
  await assert.rejects(
    adapter.requireCapability("text.embed"),
    (error: unknown) => error instanceof CapabilityUnavailableError && error.capability === "text.embed",
  );
});

test("adapter gates inference against the signed runtime inventory and forwards supported requests", async () => {
  const calls: string[] = [];
  const client = {
    handshake: async (app: HandshakePayload["app"]) => handshake(app, true),
    generateText: async (input: { prompt: string }) => { calls.push("generate"); return { output: { text: input.prompt } }; },
    embed: async (input: { input: string | string[] }) => { calls.push("embed"); return { output: { embeddings: input.input } }; },
    classify: async (input: { text: string }) => { calls.push("classify"); return { output: { label: input.text } }; },
  };
  const adapter = createTggWorldBridgeAdapter(client as never);
  const generated = await adapter.generateText({ prompt: "Draft a mission beat." });
  assert.equal((generated as { output: { text: string } }).output.text, "Draft a mission beat.");
  await assert.rejects(adapter.embed({ input: "approved lore" }), (error: unknown) =>
    error instanceof CapabilityUnavailableError && error.capability === "text.embed");
  await assert.rejects(adapter.classify({ text: "test", datasetId: "approved-dataset" }), (error: unknown) =>
    error instanceof CapabilityUnavailableError && error.capability === "text.classify");
  assert.deepEqual(calls, ["generate"]);
});

test("adapter rejects capabilities absent from its signed contract or scopes", async () => {
  const base = handshake("tgg-world", true);
  const restricted = {
    ...base,
    contract: { ...base.contract, requiredCapabilities: ["text.generate"], optionalCapabilities: [], scopes: ["inference:text"] },
  };
  const adapter = createTggWorldBridgeAdapter({
    handshake: async () => restricted,
    generateText: async () => ({ output: { text: "ok" } }),
    embed: async () => ({ output: { embeddings: [] } }),
    classify: async () => ({ output: { label: "ok" } }),
  } as never);
  assert.equal(await adapter.isCapabilityReady("text.generate"), true);
  assert.equal(await adapter.isCapabilityReady("text.embed"), false);
  await assert.rejects(adapter.embed({ input: "private project notes" }), (error: unknown) =>
    error instanceof CapabilityUnavailableError && error.reason.includes("not declared"));
});
