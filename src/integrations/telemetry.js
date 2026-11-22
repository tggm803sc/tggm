/**
 * Telemetry opt-in (W4-44).
 *
 * Nothing is sent by this build. The module only builds a bounded event when
 * the telemetry feature flag is on, using an allowlist of event names and
 * dropping personal-looking fields. The default remains off.
 */
import { isFeatureEnabled } from './feature-flags.js';

export const TELEMETRY_FORMAT = 'tgg-telemetry';
export const TELEMETRY_VERSION = 1;
export const TELEMETRY_EVENT_NAMES = Object.freeze([
  'app.boot',
  'game.start',
  'game.export',
  'export.failed',
  'import.rejected',
]);

const PRIVATE_KEYS = ['email', 'name', 'path', 'url', 'token', 'key', 'secret', 'user'];

export function telemetryEnabled(store) {
  return isFeatureEnabled('telemetry', store);
}

export function buildTelemetryEvent(name, properties = {}, { store, now = Date.now() } = {}) {
  if (!telemetryEnabled(store)) return null;
  if (!TELEMETRY_EVENT_NAMES.includes(name)) return null;
  const props = {};
  Object.entries(properties || {}).forEach(([key, value]) => {
    const lower = String(key).toLowerCase();
    if (PRIVATE_KEYS.some((word) => lower.includes(word))) return;
    if (typeof value === 'number' && Number.isFinite(value)) props[key] = value;
    else if (typeof value === 'boolean') props[key] = value;
    else if (typeof value === 'string') props[key] = value.slice(0, 48);
  });
  return {
    format: TELEMETRY_FORMAT,
    version: TELEMETRY_VERSION,
    event: name,
    at: now,
    properties: props,
  };
}

export function telemetryStatus(store) {
  return {
    enabled: telemetryEnabled(store),
    sends: false,
    events: [...TELEMETRY_EVENT_NAMES],
  };
}
