import { loadConfig } from "./config.ts";
import type { Config, ConfigOverrides } from "./config.ts";
import { ensureDir, nowIso } from "./core/fsx.ts";
import { Logger } from "./core/logger.ts";
import { AuditLog } from "./security/audit.ts";
import { AuthService } from "./security/auth.ts";
import { ModelRegistry } from "./registry/store.ts";
import { RuntimeManager } from "./runtimes/index.ts";
import { ModelGateway } from "./gateway/gateway.ts";
import { JobService } from "./jobs/service.ts";
import { WORKFLOW_LIST } from "./jobs/workflows.ts";
import { DeploymentService } from "./deployment/service.ts";
import { IntegrationService } from "./integrations/service.ts";
import { loadProviderConfig } from "./runtimes/external.ts";

export const SERVICE_NAME = "tgg-model-cloud";
export const SERVICE_VERSION = "1.0.0";
export const API_VERSION = "v1";

export class AppContext {
  readonly config: Config;
  readonly logger: Logger;
  readonly auth: AuthService;
  readonly audit: AuditLog;
  readonly registry: ModelRegistry;
  readonly runtimes: RuntimeManager;
  readonly gateway: ModelGateway;
  readonly jobs: JobService;
  readonly deployments: DeploymentService;
  readonly integrations: IntegrationService;
  readonly startedAt = nowIso();
  bootstrapToken: string | null = null;
  initialized = false;

  constructor(overrides: ConfigOverrides = {}) {
    this.config = loadConfig(overrides);
    this.logger = new Logger(this.config.logLevel, { service: SERVICE_NAME });
    this.auth = new AuthService(this.config.dataDir);
    this.audit = new AuditLog(this.config.dataDir);
    this.registry = new ModelRegistry({
      dataDir: this.config.dataDir,
      maxUploadBytes: this.config.maxUploadBytes,
      maxDatasetBytes: this.config.maxDatasetBytes,
      modelDirs: this.config.modelDirs,
    });
    this.runtimes = new RuntimeManager(this.config, this.registry);
    this.gateway = new ModelGateway({ registry: this.registry, runtimes: this.runtimes, audit: this.audit });
    this.deployments = new DeploymentService({
      dataDir: this.config.dataDir,
      registry: this.registry,
      runtimes: this.runtimes,
      audit: this.audit,
    });
    this.integrations = new IntegrationService({
      dataDir: this.config.dataDir,
      runtimes: this.runtimes,
      registry: this.registry,
    });
    this.jobs = new JobService({
      dataDir: this.config.dataDir,
      getContext: () => this,
      audit: this.audit,
    });
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await ensureDir(this.config.dataDir);
    await ensureDir(this.config.dataDir + "/registry");
    await this.audit.init();
    const { bootstrapToken } = await this.auth.init();
    if (bootstrapToken) {
      this.bootstrapToken = bootstrapToken;
      this.logger.warn("Minted a one-time bootstrap admin token.", {
        file: "data/auth/bootstrap-token.txt",
        hint: "Open that file to copy the token into the Model Lab login screen. The value is never logged.",
      });
    }
    await this.registry.init();
    await this.runtimes.init();
    await this.deployments.init();
    await this.integrations.init();
    const jobSummary = await this.jobs.init();
    this.initialized = true;
    this.logger.info("TGG Model Cloud initialized", {
      dataDir: this.config.dataDir,
      models: this.registry.stats().models,
      jobs: jobSummary.jobs,
      resumedJobs: jobSummary.resumed,
    });
  }

  async snapshot(): Promise<Record<string, unknown>> {
    const registryStats = this.registry.stats();
    const [runtimes, integrations] = await Promise.all([this.runtimes.resourceDescriptors(), this.integrations.list()]);
    const providerConfig = await loadProviderConfig(this.config.providerConfigPath);
    const models = await this.gateway.inventory();
    return {
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      apiVersion: API_VERSION,
      startedAt: this.startedAt,
      now: nowIso(),
      registry: { ...registryStats, recentModels: models.slice(0, 6) },
      runtimes,
      jobs: { stats: this.jobs.stats(), recent: this.jobs.list({ limit: 8 }) },
      deployments: this.deployments.list(),
      integrations: integrations.map((entry) => ({
        app: entry.contract.app,
        name: entry.contract.name,
        contractVersion: entry.contract.contractVersion,
        availability: entry.availability.mode,
        readyCapabilities: entry.availability.readyCapabilities,
        totalCapabilities: entry.availability.totalCapabilities,
      })),
      workflows: WORKFLOW_LIST,
      security: {
        authRequired: this.config.authRequired,
        tokens: this.auth.list().length,
        simulatedOutputEnabled: this.config.enableSimulated,
        externalProvidersConfigured: providerConfig.providers.length,
        externalProvidersEnabled: providerConfig.providers.filter((provider) => provider.enabled).length,
        signingKeyId: this.integrations.signingKeyId,
      },
      audit: (await this.audit.list({ limit: 10 })).map((entry) => ({
        at: entry.at,
        actor: entry.actor,
        action: entry.action,
        outcome: entry.outcome,
        target: entry.target,
      })),
    };
  }

  async shutdown(): Promise<void> {
    await this.runtimes.shutdown();
  }
}

export function createApp(overrides: ConfigOverrides = {}): AppContext {
  return new AppContext(overrides);
}
