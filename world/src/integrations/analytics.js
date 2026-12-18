/**
 * Analytics opt-in (W5-47). Analytics is a separate consent from the telemetry
 * feature flag; without both, no event is built and nothing is sent.
 */
import { storage as defaultStorage } from '../core/storage.js';
import { buildTelemetryEvent, telemetryEnabled } from './telemetry.js';

export const ANALYTICS_CONSENT_KEY = 'tggcu:analytics-consent:v1';
export const ANALYTICS_EVENTS = Object.freeze(['app.boot', 'game.start', 'game.export', 'export.failed', 'import.rejected']);

export function analyticsConsent(store = defaultStorage) {
  const saved = store?.readJSON?.(ANALYTICS_CONSENT_KEY, null);
  return saved === true;
}

export function setAnalyticsConsent(enabled, store = defaultStorage) {
  if (!store?.writeJSON?.(ANALYTICS_CONSENT_KEY, Boolean(enabled))) {
    return { ok: false, message: 'Analytics consent could not be saved on this device.' };
  }
  return {
    ok: true,
    enabled: Boolean(enabled),
    message: enabled ? 'Analytics opt-in saved; no events are sent by this build.' : 'Analytics opt-out saved.',
  };
}

export function analyticsStatus(store = defaultStorage) {
  return {
    consented: analyticsConsent(store),
    telemetryEnabled: telemetryEnabled(store),
    sends: false,
    events: [...ANALYTICS_EVENTS],
  };
}

export function buildAnalyticsEvent(name, properties = {}, { store = defaultStorage, now = Date.now() } = {}) {
  if (!analyticsConsent(store)) return null;
  if (!ANALYTICS_EVENTS.includes(name)) return null;
  return buildTelemetryEvent(name, properties, { store, now });
}

export function clearAnalyticsConsent(store = defaultStorage) {
  return setAnalyticsConsent(false, store);
}
