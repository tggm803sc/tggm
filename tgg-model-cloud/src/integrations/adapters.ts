import type { TggModelCloudBridgeClient } from "./client.ts";
import type { IntegrationApp, IntegrationCapability, IntegrationContract } from "./contracts.ts";
import type { HandshakePayload, IntegrationAvailability } from "./service.ts";

type BridgeAdapterClient = Pick<TggModelCloudBridgeClient, "handshake" | "generateText" | "embed" | "classify">;

export class CapabilityUnavailableError extends Error {
  readonly capability: IntegrationCapability;
  readonly mode: IntegrationAvailability["mode"];
  readonly reason: string;

  constructor(capability: IntegrationCapability, availability: IntegrationAvailability, reasonOverride?: string) {
    const entry = availability.capabilities.find((item) => item.capability === capability);
    const reason = reasonOverride ?? entry?.reason ?? "Capability is not declared by this integration.";
    super(`Model Cloud capability "${capability}" is unavailable: ${reason}`);
    this.name = "CapabilityUnavailableError";
    this.capability = capability;
    this.mode = availability.mode;
    this.reason = reason;
  }
}

export interface IntegrationHealth {
  app: IntegrationApp;
  contract: IntegrationContract;
  mode: IntegrationAvailability["mode"];
  readyCapabilities: number;
  totalCapabilities: number;
  capabilities: IntegrationAvailability["capabilities"];
  signedAt: string;
  note: string;
  /** A signed handshake proves integration identity, not inference availability. */
  handshakeVerified: true;
}

export class TggAppBridgeAdapter {
  private readonly client: BridgeAdapterClient;
  readonly app: IntegrationApp;

  constructor(client: BridgeAdapterClient, app: IntegrationApp) {
    this.client = client;
    this.app = app;
  }

  async health(): Promise<IntegrationHealth> {
    const handshake: HandshakePayload = await this.client.handshake(this.app);
    return {
      app: handshake.app,
      contract: handshake.contract,
      mode: handshake.availability.mode,
      readyCapabilities: handshake.availability.readyCapabilities,
      totalCapabilities: handshake.availability.totalCapabilities,
      capabilities: handshake.availability.capabilities,
      signedAt: handshake.issuedAt,
      note: handshake.note,
      handshakeVerified: true,
    };
  }

  async generateText(input: { prompt: string; model?: string | null; maxTokens?: number; temperature?: number }) {
    await this.requireCapability("text.generate");
    return this.client.generateText(input);
  }

  async embed(input: { input: string | string[]; model?: string | null }) {
    await this.requireCapability("text.embed");
    return this.client.embed(input);
  }

  async classify(input: { text: string; datasetId: string; model?: string | null }) {
    await this.requireCapability("text.classify");
    return this.client.classify(input);
  }

  async isCapabilityReady(capability: IntegrationCapability): Promise<boolean> {
    const health = await this.health();
    const declared = [...health.contract.requiredCapabilities, ...(health.contract.optionalCapabilities ?? [])].includes(capability);
    return declared && health.contract.scopes.includes(capabilityScope(capability)) &&
      health.capabilities.some((entry) => entry.capability === capability && entry.ready);
  }

  async requireCapability(capability: IntegrationCapability): Promise<void> {
    const health = await this.health();
    const declared = [...health.contract.requiredCapabilities, ...(health.contract.optionalCapabilities ?? [])].includes(capability);
    const scope = capabilityScope(capability);
    const scoped = health.contract.scopes.includes(scope);
    const availability = { mode: health.mode, readyCapabilities: health.readyCapabilities, totalCapabilities: health.totalCapabilities, capabilities: health.capabilities };
    if (!declared) throw new CapabilityUnavailableError(capability, availability, "Capability is not declared by this integration contract.");
    if (!scoped) throw new CapabilityUnavailableError(capability, availability, `Integration contract does not grant ${scope}.`);
    if (!health.capabilities.some((entry) => entry.capability === capability && entry.ready)) {
      throw new CapabilityUnavailableError(capability, availability);
    }
  }
}

export const createTggWorldBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "tgg-world");
export const createGraphicsStudioBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "graphics-studio");
export const createVfxSupervisorBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "vfx-supervisor");
export const createSoundStudioBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "sound-studio");
export const createTggOsBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "tgg-os");
export const createConnectBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "connect");
export const createAutopilotBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "autopilot");

export const createFilmProductionSupervisorBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "film-production-supervisor");
export const createConceptDesignerSupervisorBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "concept-designer-supervisor");
export const createGameProductionSupervisorBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "game-production-supervisor");
export const createGameConceptDesignerSupervisorBridgeAdapter = (client: BridgeAdapterClient) => new TggAppBridgeAdapter(client, "game-concept-designer-supervisor");

function capabilityScope(capability: IntegrationCapability): string {
  if (capability === "text.generate") return "inference:text";
  if (capability === "text.embed") return "inference:embeddings";
  if (capability === "text.classify") return "inference:classification";
  if (capability === "image.generate") return "inference:image";
  if (capability === "multimodal.understand") return "inference:multimodal";
  return "inference:audio";
}
