import crypto from "node:crypto";
import path from "node:path";
import { promises as fs } from "node:fs";
import { ensureDir, nowIso, pathExists, writeFileAtomic, writeJsonAtomic } from "../core/fsx.ts";
import { notFound } from "../core/errors.ts";
import type { RuntimeManager } from "../runtimes/index.ts";
import type { ModelRegistry } from "../registry/store.ts";
import type { IntegrationApp, IntegrationCapability, IntegrationContract } from "./contracts.ts";
import { CONTRACTS, INTEGRATION_APPS, isIntegrationApp } from "./contracts.ts";

export interface CapabilityAvailability {
  capability: IntegrationCapability;
  /** Optional capabilities are reported but do not block the integration's overall readiness mode. */
  required: boolean;
  ready: boolean;
  runtimes: Array<{ id: string; status: string; reason: string }>;
  registeredModels: number;
  reason: string;
}

export interface IntegrationAvailability {
  /** Counts below include required capabilities only; optional readiness is shown per entry. */
  mode: "ready" | "partial" | "awaiting-infrastructure";
  readyCapabilities: number;
  totalCapabilities: number;
  capabilities: CapabilityAvailability[];
}

export interface IntegrationView {
  contract: IntegrationContract;
  availability: IntegrationAvailability;
  handshakePath: string;
}

export interface HandshakePayload {
  app: IntegrationApp;
  contract: IntegrationContract;
  availability: IntegrationAvailability;
  issuedAt: string;
  algorithm: "ed25519";
  keyId: string;
  publicKey: string;
  signature: string;
  note: string;
}

export class IntegrationService {
  private readonly dir: string;
  private readonly runtimes: RuntimeManager;
  private readonly registry: ModelRegistry;
  private privateKeyPem = "";
  private publicKeyPem = "";
  private keyId = "";

  constructor(deps: { dataDir: string; runtimes: RuntimeManager; registry: ModelRegistry }) {
    this.dir = path.join(deps.dataDir, "integrations");
    this.runtimes = deps.runtimes;
    this.registry = deps.registry;
  }

  async init(): Promise<void> {
    await ensureDir(this.dir);
    const privatePath = path.join(this.dir, "signing-key.pem");
    const publicPath = path.join(this.dir, "signing-key.pub.pem");
    if (await pathExists(privatePath)) {
      this.privateKeyPem = await fs.readFile(privatePath, "utf8");
      this.publicKeyPem = await fs.readFile(publicPath, "utf8");
    } else {
      const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
      this.privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
      this.publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
      await writeFileAtomic(privatePath, this.privateKeyPem, 0o600);
      await writeFileAtomic(publicPath, this.publicKeyPem, 0o644);
    }
    this.keyId = crypto.createHash("sha256").update(this.publicKeyPem).digest("hex").slice(0, 16);
    await writeJsonAtomic(path.join(this.dir, "public-key.json"), {
      algorithm: "ed25519",
      keyId: this.keyId,
      publicKey: this.publicKeyPem,
      createdAt: nowIso(),
    });
  }

  async list(): Promise<IntegrationView[]> {
    const views: IntegrationView[] = [];
    for (const app of INTEGRATION_APPS) {
      views.push(await this.view(app));
    }
    return views;
  }

  async view(app: string): Promise<IntegrationView> {
    if (!isIntegrationApp(app)) throw notFound(`Unknown integration app "${app}"`);
    const contract = CONTRACTS[app];
    return {
      contract,
      availability: await this.availability(contract.requiredCapabilities, contract.optionalCapabilities ?? []),
      handshakePath: `/v1/integrations/${app}/handshake`,
    };
  }

  async handshake(app: string): Promise<HandshakePayload> {
    const view = await this.view(app);
    const issuedAt = nowIso();
    const readiness = view.availability.mode === "ready" ? "ready" : view.availability.mode;
    const note =
      readiness === "ready"
        ? "Every capability in this contract is served by a local runtime on this host."
        : `Contract signed, but this host currently reports ${readiness}. Consumers get a 503 awaiting-infrastructure response rather than fabricated output.`;
    const unsigned = {
      app: view.contract.app,
      contract: view.contract,
      availability: view.availability,
      issuedAt,
      algorithm: "ed25519" as const,
      keyId: this.keyId,
      publicKey: this.publicKeyPem,
      note,
    };
    const signature = crypto.sign(null, Buffer.from(canonicalize(unsigned)), this.privateKeyPem).toString("base64");
    return { ...unsigned, signature };
  }

  verify(payload: Omit<HandshakePayload, "signature">, signature: string): boolean {
    try {
      return crypto.verify(null, Buffer.from(canonicalize(payload)), this.publicKeyPem, Buffer.from(signature, "base64"));
    } catch {
      return false;
    }
  }

  get publicKey(): string {
    return this.publicKeyPem;
  }

  get signingKeyId(): string {
    return this.keyId;
  }

  private async availability(required: IntegrationCapability[], optional: IntegrationCapability[] = []): Promise<IntegrationAvailability> {
    const descriptors = await this.runtimes.descriptors();
    const models = this.registry.list();
    const requested = [...new Set([...required, ...optional])];
    const resolved: CapabilityAvailability[] = requested.map((capability) => {
      const matching = descriptors.filter((descriptor) => descriptor.capabilities.includes(capability));
      const ready = matching.filter((descriptor) => descriptor.status === "available");
      const registeredModels = models.filter((model) => model.capabilities.includes(capability) && model.versions.length > 0).length;
      return {
        capability,
        required: required.includes(capability),
        ready: ready.length > 0,
        runtimes: matching.map((descriptor) => ({ id: descriptor.id, status: descriptor.status, reason: descriptor.reason })),
        registeredModels,
        reason:
          ready.length > 0
            ? `Served locally by ${ready.map((descriptor) => descriptor.id).join(", ")}.`
            : matching.length > 0
              ? matching.map((descriptor) => `${descriptor.id}: ${descriptor.reason}`).join(" ")
              : "No runtime advertises this capability. Install one explicitly; nothing is downloaded automatically.",
      };
    });
    const requiredEntries = resolved.filter((entry) => entry.required);
    const readyCapabilities = requiredEntries.filter((entry) => entry.ready).length;
    return {
      mode: readyCapabilities === requiredEntries.length ? "ready" : readyCapabilities === 0 ? "awaiting-infrastructure" : "partial",
      readyCapabilities,
      totalCapabilities: requiredEntries.length,
      capabilities: resolved,
    };
  }
}

/** Deterministic JSON so signatures are reproducible. */
export function canonicalize(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((entry) => sortValue(entry));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortValue((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}
