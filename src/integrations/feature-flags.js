/**
 * Integration feature flags (W4-33).
 *
 * Defaults are explicit and conservative: local-only features are on, anything
 * remote or telemetry-like is off. Overrides are stored locally and unknown
 * flags are refused so a typo cannot silently create a switch.
 */
import { storage as defaultStorage } from '../core/storage.js';

export const FEATURE_FLAGS_KEY = 'tggcu:feature-flags:v1';

export const FEATURE_FLAGS = Object.freeze({
  bridgeAssetDiscovery: {
    label: 'Bridge asset discovery',
    hint: 'Let a host bridge offer TGG assets.',
    default: true,
  },
  offlineSyncQueue: {
    label: 'Offline sync queue',
    hint: 'Queue exports until the host acknowledges them.',
    default: true,
  },
  remoteAssets: {
    label: 'Remote assets',
    hint: 'Allow HTTPS asset URLs that pass the allowlist.',
    default: false,
  },
  telemetry: {
    label: 'Telemetry',
    hint: 'Off by default; no telemetry is sent by this build.',
    default: false,
  },
  diagnosticsOverlay: {
    label: 'Diagnostics overlay',
    hint: 'Show renderer and scene diagnostics in the viewport.',
    default: false,
  },
});

export function featureFlags(store = defaultStorage) {
  const saved = store.readJSON(FEATURE_FLAGS_KEY, {});
  const resolved = {};
  Object.entries(FEATURE_FLAGS).forEach(([id, flag]) => {
    resolved[id] = typeof saved?.[id] === 'boolean' ? saved[id] : flag.default;
  });
  return resolved;
}

export function isFeatureEnabled(id, store = defaultStorage) {
  if (!Object.hasOwn(FEATURE_FLAGS, id)) return false;
  return featureFlags(store)[id];
}

export function setFeatureFlag(id, enabled, store = defaultStorage) {
  if (!Object.hasOwn(FEATURE_FLAGS, id)) {
    return { ok: false, message: `Unknown feature flag “${id}”.` };
  }
  const next = { ...featureFlags(store), [id]: Boolean(enabled) };
  if (!store.writeJSON(FEATURE_FLAGS_KEY, next)) {
    return { ok: false, message: 'Feature flags could not be saved on this device.' };
  }
  return { ok: true, flags: next };
}

export function resetFeatureFlags(store = defaultStorage) {
  return store.writeJSON(FEATURE_FLAGS_KEY, {});
}
