/**
 * Integration health check (W4-29).
 *
 * One pure report for hosts and diagnostics: every declared service has an
 * adapter, every format carries an id, media type and usable version, and the
 * bridge handshake is in a state the UI can explain. The check never throws and
 * never reads the scene, so it can run on boot, in settings and in a report.
 */
import { adapterCoverage, SERVICE_ADAPTERS } from './adapters.js';
import { BRIDGE_PROTOCOL_VERSION } from '../core/contracts.js';
import { INTEGRATION_MANIFEST } from './manifest.js';
import { bridgeStatus } from './tgg.js';

/** A ready host handshake older than this is worth flagging. */
export const HEALTH_HANDSHAKE_STALE_MS = 10 * 60 * 1000;

const note = (code, severity, message) => ({ code, severity, message });

function formatProblems(formats) {
  const problems = [];
  Object.entries(formats).forEach(([key, format]) => {
    if (!format?.id || typeof format.id !== 'string') problems.push(`The ${key} format has no id.`);
    if (!format?.mediaType) problems.push(`The ${key} format has no media type.`);
    const version = format?.version;
    const versionOk = typeof version === 'number'
      ? Number.isInteger(version) && version >= 1
      : typeof version === 'string' && version.length > 0;
    if (!versionOk) problems.push(`The ${key} format has no usable version.`);
  });
  return problems;
}

function bridgeHealth(report, issues) {
  const handshake = report?.handshake || { state: 'idle', host: null, elapsedMs: 0, error: null };
  const elapsedMs = Number.isFinite(handshake.elapsedMs) ? Math.max(0, handshake.elapsedMs) : 0;
  const available = !!report?.available;
  const stale = handshake.state === 'ready' && elapsedMs > HEALTH_HANDSHAKE_STALE_MS;

  if (handshake.state === 'timeout') {
    issues.push(note('bridge.timeout', 'warning', handshake.error || 'The host did not acknowledge the handshake.'));
  } else if (handshake.state === 'unavailable') {
    issues.push(note('bridge.unavailable', 'info', handshake.error || 'No host bridge is available.'));
  }
  if (stale) {
    issues.push(note('bridge.stale', 'warning', `The host handshake is ${Math.round(elapsedMs / 1000)} s old.`));
  }

  return {
    available,
    state: handshake.state,
    host: handshake.host
      ? {
        id: handshake.host.id,
        name: handshake.host.name,
        version: handshake.host.version,
        capabilities: Array.isArray(handshake.host.capabilities) ? handshake.host.capabilities.length : 0,
      }
      : null,
    elapsedMs,
    stale,
  };
}

/**
 * @param {{ bridge?: object, services?: object[], formats?: object, now?: number }} options
 *   `bridge` injects a `bridgeStatus()` shape; the rest default to the manifest.
 */
export function integrationHealth({ bridge = null, services = INTEGRATION_MANIFEST.services, formats = INTEGRATION_MANIFEST.formats, now = Date.now() } = {}) {
  const issues = [];
  const seen = new Set();

  services.forEach((service) => {
    if (seen.has(service.id)) issues.push(note('service.duplicate', 'error', `The ${service.id} service is declared twice.`));
    seen.add(service.id);
    if (!Array.isArray(service.exports) || service.exports.length === 0) {
      issues.push(note('service.exports', 'error', `The ${service.id} service declares no exports.`));
    }
  });

  const coverage = adapterCoverage(services);
  coverage.problems.forEach((message) => issues.push(note('service.adapter', 'error', message)));
  formatProblems(formats).forEach((message) => issues.push(note('format.schema', 'error', message)));

  const bridgeState = bridgeHealth(bridge || bridgeStatus(), issues);

  const counts = issues.reduce(
    (total, issue) => ({ ...total, [issue.severity]: total[issue.severity] + 1 }),
    { error: 0, warning: 0, info: 0 },
  );
  const status = counts.error > 0 ? 'degraded' : counts.warning > 0 ? 'attention' : 'ok';

  return {
    status,
    checkedAt: now,
    version: INTEGRATION_MANIFEST.version,
    protocol: BRIDGE_PROTOCOL_VERSION,
    services: services.map((service) => ({
      id: service.id,
      module: service.module,
      exports: Array.isArray(service.exports) ? service.exports.length : 0,
      adapter: SERVICE_ADAPTERS.has(service.id),
    })),
    formats: Object.entries(formats).map(([key, format]) => ({
      key,
      id: format?.id || '',
      version: format?.version ?? null,
      mediaType: format?.mediaType || '',
    })),
    bridge: bridgeState,
    issues,
    counts,
  };
}

/** One line for the settings panel and diagnostics summary. */
export function healthSummary(health = integrationHealth()) {
  const parts = [`${health.services.length} services`, `${health.formats.length} formats`];
  if (health.bridge.state === 'ready' && health.bridge.host) parts.push(`host ${health.bridge.host.name}`);
  if (health.issues.length) parts.push(`${health.issues.length} note${health.issues.length === 1 ? '' : 's'}`);
  return `Integration health: ${health.status} · ${parts.join(' · ')}`;
}
