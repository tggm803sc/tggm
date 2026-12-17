/**
 * TGG Shared Service Registry & Dependency Manager
 * Connects all 14 TGG systems without replacing existing applications.
 */

export const DEFAULT_TGG_SERVICES = [
  { id: 'tgg-server', name: 'TGG Server and Hosting', track: 'infrastructure', repoPath: 'infra/oci', dependsOn: [] },
  { id: 'tgg-container-engine', name: 'TGG Container Engine', track: 'infrastructure', repoPath: 'tgg-container', dependsOn: ['tgg-server'] },
  { id: 'tgg-release-engine', name: 'TGG Release Engine', track: 'infrastructure', repoPath: 'tgg-deploy', dependsOn: ['tgg-server', 'tgg-container-engine'] },
  { id: 'tgg-os', name: 'TGG OS', track: 'infrastructure', repoPath: 'tgg-app', dependsOn: ['tgg-server', 'tgg-release-engine'] },
  { id: 'tgg-model-cloud', name: 'TGG Model Cloud', track: 'ai', repoPath: 'tgg-model-cloud', dependsOn: ['tgg-container-engine'] },
  { id: 'tgg-gravity', name: 'TGG Gravity', track: 'ai', repoPath: 'tgg-connect', dependsOn: ['tgg-server'] },
  { id: 'tgg-builder', name: 'TGG Builder', track: 'ai', repoPath: 'tgg-forge', dependsOn: ['tgg-gravity', 'tgg-release-engine'] },
  { id: 'tgg-bot', name: 'TGG Bot', track: 'ai', repoPath: 'tgg-agent', dependsOn: ['tgg-model-cloud', 'tgg-gravity'] },
  { id: 'tgg-agent-factory', name: 'TGG Agent Factory', track: 'ai', repoPath: 'tgg-intelligence', dependsOn: ['tgg-bot', 'tgg-model-cloud'] },
  { id: 'tgg-autopilot', name: 'TGG Autopilot', track: 'ai', repoPath: 'tgg-flow', dependsOn: ['tgg-builder', 'tgg-agent-factory', 'tgg-release-engine'] },
  { id: 'tgg-sound-studio', name: 'TGG Sound Studio', track: 'entertainment', repoPath: 'tgg-studios', dependsOn: ['tgg-server'] },
  { id: 'tgg-creative-universe', name: 'TGG Creative Universe', track: 'entertainment', repoPath: 'tgg-game3d', dependsOn: ['tgg-model-cloud', 'tgg-sound-studio'] },
  { id: 'tgg-studios', name: 'TGG Studios', track: 'entertainment', repoPath: 'tgg-studios', dependsOn: ['tgg-creative-universe', 'tgg-sound-studio'] },
  { id: 'tgg-world', name: 'TGG World', track: 'entertainment', repoPath: 'world', dependsOn: ['tgg-server', 'tgg-creative-universe', 'tgg-studios'] },
];

export class ServiceRegistry {
  constructor(initialServices = DEFAULT_TGG_SERVICES) {
    this.services = new Map();
    for (const svc of initialServices) {
      this.register(svc);
    }
  }

  register({ id, name, track, repoPath, dependsOn = [], healthUrl = null }) {
    if (!id || !name) throw new Error('Service id and name are required');
    const existing = this.services.get(id);
    const record = {
      id,
      name,
      track: track || 'core',
      repoPath: repoPath || id,
      dependsOn: Array.isArray(dependsOn) ? dependsOn : [],
      healthUrl,
      status: existing?.status || 'registered',
      lastCheckedAt: existing?.lastCheckedAt || null,
      lastError: existing?.lastError || null,
      latencyMs: existing?.latencyMs ?? null,
    };
    this.services.set(id, record);
    return record;
  }

  resolveStartupOrder() {
    const visited = new Set();
    const visiting = new Set();
    const order = [];

    const visit = (id) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) throw new Error(`Circular dependency detected at ${id}`);
      const svc = this.services.get(id);
      if (!svc) throw new Error(`Unknown dependency: ${id}`);
      visiting.add(id);
      for (const dep of svc.dependsOn) {
        if (this.services.has(dep)) visit(dep);
      }
      visiting.delete(id);
      visited.add(id);
      order.push(id);
    };

    for (const id of this.services.keys()) visit(id);
    return order;
  }

  async probeService(id, { timeoutMs = 2000 } = {}) {
    const svc = this.services.get(id);
    if (!svc) throw new Error(`Unknown service: ${id}`);

    const started = Date.now();
    svc.lastCheckedAt = new Date().toISOString();

    if (!svc.healthUrl) {
      svc.status = 'configured_local';
      svc.lastError = null;
      svc.latencyMs = 0;
      return svc;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(svc.healthUrl, { signal: controller.signal });
      svc.latencyMs = Date.now() - started;
      if (res.ok) {
        svc.status = 'healthy';
        svc.lastError = null;
      } else {
        svc.status = 'degraded';
        svc.lastError = `HTTP ${res.status}`;
      }
    } catch (err) {
      svc.latencyMs = Date.now() - started;
      svc.status = 'unavailable';
      svc.lastError = err.name === 'AbortError' ? 'Timeout' : err.message;
    } finally {
      clearTimeout(timer);
    }
    return svc;
  }

  async probeAll(options = {}) {
    const results = [];
    for (const id of this.resolveStartupOrder()) {
      results.push(await this.probeService(id, options));
    }
    return results;
  }

  getDependencyHealth(id) {
    const svc = this.services.get(id);
    if (!svc) throw new Error(`Unknown service: ${id}`);
    const unavailableDeps = svc.dependsOn.filter((depId) => {
      const dep = this.services.get(depId);
      return dep && (dep.status === 'unavailable' || dep.status === 'degraded');
    });
    return {
      id,
      status: svc.status,
      dependenciesReady: unavailableDeps.length === 0,
      blockedBy: unavailableDeps,
    };
  }

  list() {
    return Array.from(this.services.values());
  }
}
