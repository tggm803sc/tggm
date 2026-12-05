import type { TggModelCloudBridgeClient } from "./client.ts";
import type { IntegrationApp, IntegrationCapability } from "./contracts.ts";
import type { HandshakePayload, IntegrationAvailability } from "./service.ts";

export class CapabilityUnavailableError extends Error {
  readonly capability: IntegrationCapability;
  readonly mode: IntegrationAvailability["mode"];
  readonly reason: string;

  constructor(capability: IntegrationCapability, availability: IntegrationAvailability) {
    const entry = availability.capabilities.find((item) => item.capability === capability);
    const reason = entry?.reason ?? "Capability is not declared by this integration.";
    super(`Model Cloud capability "${capability}" is unavailable: ${reason}`);
    this.name = "CapabilityUnavailableError";
    this.capability = capability;
    this.mode = availability.mode;
    this.reason = reason;
  }
}

export interface IntegrationHealth {
  app: IntegrationApp;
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
  private readonly client: Pick<TggModelCloudBridgeClient, "handshake">;
  readonly app: IntegrationApp;

  constructor(client: Pick<TggModelCloudBridgeClient, "handshake">, app: IntegrationApp) {
    this.client = client;
    this.app = app;
  }

  async health(): Promise<IntegrationHealth> {
    const handshake: HandshakePayload = await this.client.handshake(this.app);
    return {
      app: handshake.app,
      mode: handshake.availability.mode,
      readyCapabilities: handshake.availability.readyCapabilities,
      totalCapabilities: handshake.availability.totalCapabilities,
      capabilities: handshake.availability.capabilities,
      signedAt: handshake.issuedAt,
      note: handshake.note,
      handshakeVerified: true,
    };
  }

  async isCapabilityReady(capability: IntegrationCapability): Promise<boolean> {
    const health = await this.health();
    return health.capabilities.some((entry) => entry.capability === capability && entry.ready);
  }

  async requireCapability(capability: IntegrationCapability): Promise<void> {
    const health = await this.health();
    if (!health.capabilities.some((entry) => entry.capability === capability && entry.ready)) {
      throw new CapabilityUnavailableError(capability, {
        mode: health.mode,
        readyCapabilities: health.readyCapabilities,
        totalCapabilities: health.totalCapabilities,
        capabilities: health.capabilities,
      });
    }
  }
}

export const createTggWorldBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "tgg-world");
export const createGraphicsStudioBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "graphics-studio");
export const createVfxSupervisorBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "vfx-supervisor");
export const createSoundStudioBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "sound-studio");
export const createTggOsBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "tgg-os");
export const createConnectBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "connect");
export const createAutopilotBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "autopilot");

export const createFilmProductionSupervisorBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "film-production-supervisor");
export const createConceptDesignerSupervisorBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "concept-designer-supervisor");
export const createGameProductionSupervisorBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "game-production-supervisor");
export const createGameConceptDesignerSupervisorBridgeAdapter = (client: Pick<TggModelCloudBridgeClient, "handshake">) => new TggAppBridgeAdapter(client, "game-concept-designer-supervisor");
