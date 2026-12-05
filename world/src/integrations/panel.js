/**
 * Integration settings panel summary (W4-31).
 *
 * The panel itself is DOM; this module turns bridge status, the health report
 * and the sync queue into bounded lines the panel can render and tests can
 * assert without a browser. It never reads the scene or the network.
 */
import { INTEGRATION_MANIFEST } from './manifest.js';
import { freeBuffHostLabel } from './freebuff-host.js';

const MAX_ISSUES = 4;
const MAX_TEXT = 120;

const clampText = (value) => String(value ?? '').slice(0, MAX_TEXT);

export function integrationPanelSummary({
  bridge = {},
  health = {},
  queueSize = 0,
  freebuff = null,
} = {}) {
  const handshake = bridge.handshake || {};
  const host = handshake.host || null;
  const issues = Array.isArray(health.issues) ? health.issues : [];
  const services = Array.isArray(health.services) ? health.services.length : INTEGRATION_MANIFEST.services.length;
  const formats = Array.isArray(health.formats) ? health.formats.length : Object.keys(INTEGRATION_MANIFEST.formats).length;
  const globals = Array.isArray(bridge.globals) ? bridge.globals.filter(Boolean) : [];
  const capabilities = host && Array.isArray(host.capabilities) ? host.capabilities : [];
  return {
    status: health.status || 'unknown',
    handshake: handshake.state || 'idle',
    services,
    formats,
    globals,
    host: host ? { name: clampText(host.name || host.id), version: clampText(host.version || ''), capabilities: capabilities.length } : null,
    issues: issues.slice(0, MAX_ISSUES).map((issue) => ({
      severity: issue.severity || 'info',
      message: clampText(issue.message || issue.code),
    })),
    issueCount: issues.length,
    queue: Math.max(0, Math.round(Number(queueSize) || 0)),
    freebuff: freebuff?.detected ? freebuff : null,
  };
}

/** Only the lines the health/handshake row does not already show. */
export function integrationPanelLines(summary) {
  const lines = [];
  if (summary.freebuff) lines.push(freeBuffHostLabel(summary.freebuff));
  if (summary.queue) lines.push(`${summary.queue} export${summary.queue === 1 ? '' : 's'} waiting for delivery`);
  if (summary.issueCount) {
    const shown = summary.issues.map((issue) => `${issue.severity}: ${issue.message}`).join(' · ');
    lines.push(`Notes (${summary.issueCount}): ${shown}`);
  }
  return lines;
}
