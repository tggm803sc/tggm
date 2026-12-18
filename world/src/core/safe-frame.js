/**
 * Camera safe-frame guides.
 *
 * Broadcast composition uses two nested insets: action-safe (about 90%) and
 * title-safe (about 80%). The geometry is normalised 0–1, so the viewport can
 * draw it with percentages and a host can use the same numbers for an export
 * crop. Settings are a browser preference (`app.settings.safeFrame`), not part
 * of the project document.
 */
import { app, emit, savePrefs } from './state.js';

export const SAFE_FRAME_DEFAULTS = Object.freeze({
  enabled: false,
  action: 0.9,
  title: 0.8,
  thirds: true,
  center: true,
});

export const SAFE_FRAME_LIMITS = Object.freeze({
  action: [0.5, 0.98],
  title: [0.4, 0.98],
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value)));

export function validateSafeFrameSettings(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, errors: ['Safe-frame settings are missing.'] };
  }
  const errors = [];
  const action = Number(payload.action ?? SAFE_FRAME_DEFAULTS.action);
  const title = Number(payload.title ?? SAFE_FRAME_DEFAULTS.title);
  if (!Number.isFinite(action) || action < SAFE_FRAME_LIMITS.action[0] || action > SAFE_FRAME_LIMITS.action[1]) {
    errors.push(`Action-safe must be between ${SAFE_FRAME_LIMITS.action[0]} and ${SAFE_FRAME_LIMITS.action[1]}.`);
  }
  if (!Number.isFinite(title) || title < SAFE_FRAME_LIMITS.title[0] || title > SAFE_FRAME_LIMITS.title[1]) {
    errors.push(`Title-safe must be between ${SAFE_FRAME_LIMITS.title[0]} and ${SAFE_FRAME_LIMITS.title[1]}.`);
  }
  if (Number.isFinite(action) && Number.isFinite(title) && title > action) {
    errors.push('Title-safe cannot be larger than action-safe.');
  }
  if (payload.thirds != null && typeof payload.thirds !== 'boolean') errors.push('Thirds guide must be a boolean.');
  if (payload.center != null && typeof payload.center !== 'boolean') errors.push('Centre cross must be a boolean.');
  return { ok: errors.length === 0, errors };
}

function rect(fraction) {
  const inset = (1 - fraction) / 2;
  return { left: inset, top: inset, width: fraction, height: fraction };
}

/** Normalised guides: nested rectangles, thirds lines and the centre cross. */
export function safeFrameGeometry(payload = {}) {
  const action = clamp(payload.action ?? SAFE_FRAME_DEFAULTS.action, ...SAFE_FRAME_LIMITS.action);
  const title = clamp(payload.title ?? SAFE_FRAME_DEFAULTS.title, ...SAFE_FRAME_LIMITS.title);
  return {
    action: rect(action),
    title: rect(Math.min(title, action)),
    thirds: { x: [1 / 3, 2 / 3], y: [1 / 3, 2 / 3] },
    center: { x: 0.5, y: 0.5 },
    show: {
      thirds: payload.thirds !== false,
      center: payload.center !== false,
    },
  };
}

export function safeFrameSettings() {
  return { ...SAFE_FRAME_DEFAULTS, ...(app.settings?.safeFrame || {}) };
}

export function safeFrameReport(payload = safeFrameSettings()) {
  const settings = { ...SAFE_FRAME_DEFAULTS, ...payload };
  return {
    enabled: settings.enabled === true,
    settings,
    geometry: safeFrameGeometry(settings),
  };
}

/** Toggle or edit the guides; invalid values leave the saved settings alone. */
export function setSafeFrame(patch = {}) {
  const next = {
    ...safeFrameSettings(),
    ...(typeof patch === 'boolean' ? { enabled: patch } : patch),
  };
  const check = validateSafeFrameSettings(next);
  if (!check.ok) return { ...check, settings: safeFrameSettings() };
  app.settings.safeFrame = next;
  savePrefs();
  const report = safeFrameReport(next);
  emit('safeframe:changed', report);
  return { ok: true, settings: next, report, message: next.enabled ? 'Safe-frame guides on.' : 'Safe-frame guides off.' };
}
