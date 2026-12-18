/**
 * Device-aware rendering profiles. Profiles only change renderer settings that
 * are safe to change at runtime; antialiasing is fixed when the context is made.
 *
 * A profile also carries the cinematic frame, a render cap for battery saving
 * and whether adaptive resolution may move the pixel ratio.
 */
import { app, emit, on, savePrefs } from '../core/state.js';
import { view, setBloom, setPostFX } from '../core/scene.js';
import { adaptivePixelRatio, clampPixelRatio } from '../core/render-budget.js';

export const BASE_EXPOSURE = 1.05;
export const DEFAULT_BLOOM = Object.freeze({ strength: 0.38, radius: 0.55, threshold: 0.9 });
export const ADAPTIVE_INTERVAL_MS = 1200;

export const RENDER_PROFILES = {
  desktop: {
    label: 'Desktop · High',
    hint: 'Full resolution, soft shadows and bloom',
    pixelRatio: 2,
    shadows: true,
    bloom: true,
    shadowMapSize: 2048,
  },
  balanced: {
    label: 'Balanced',
    hint: 'Reduced pixel ratio for larger scenes',
    pixelRatio: 1.5,
    shadows: true,
    bloom: true,
    shadowMapSize: 1024,
  },
  mobile: {
    label: 'Mobile · Fast',
    hint: 'Lower resolution, no shadow pass or bloom',
    pixelRatio: 1,
    shadows: false,
    bloom: false,
    shadowMapSize: 512,
  },
  cinematic: {
    label: 'Cinematic · 2.39:1',
    hint: 'Filmic exposure, soft bloom and 2.39:1 letterbox at full resolution',
    pixelRatio: 2,
    shadows: true,
    bloom: true,
    shadowMapSize: 2048,
    exposure: 1.18,
    bloomSettings: { strength: 0.62, radius: 0.72, threshold: 0.82 },
    frame: 2.39,
    adaptive: false,
  },
  battery: {
    label: 'Battery saver',
    hint: '0.75× resolution, no shadows or bloom, 30 fps render cap',
    pixelRatio: 0.75,
    shadows: false,
    bloom: false,
    shadowMapSize: 512,
    frameCap: 30,
    targetMs: 33.3,
  },
};

const devicePixelRatio = () => (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);

const adaptive = { ratio: null, lastChange: 0, report: null, bound: false };

export function recommendedRenderProfile(width = typeof window !== 'undefined' ? window.innerWidth : 1280, touch = app.abilities.touch) {
  return touch || width < 760 ? 'mobile' : 'desktop';
}

export function resolveRenderProfile(name = 'auto') {
  const key = name === 'auto' || !RENDER_PROFILES[name] ? recommendedRenderProfile() : name;
  return { id: key, ...RENDER_PROFILES[key] };
}

export function currentRenderProfile() {
  return resolveRenderProfile(app.settings.renderProfile || 'auto');
}

/**
 * Apply a profile to the live renderer and preferences. Safe to call before
 * the renderer exists: settings are still recorded.
 */
export function applyRenderProfile(name = 'auto', { persist = true } = {}) {
  const profile = resolveRenderProfile(name);
  app.settings.renderProfile = name;
  app.settings.pixelRatio = profile.pixelRatio;
  app.settings.shadows = profile.shadows;
  app.settings.bloom = profile.bloom;
  app.settings.frameCap = profile.frameCap || 0;
  app.settings.frame = profile.frame || null;
  app.settings.adaptivePixelRatio = profile.adaptive !== false;
  adaptive.ratio = null;
  adaptive.lastChange = 0;

  const renderer = view.renderer;
  if (renderer) {
    renderer.setPixelRatio(clampPixelRatio(profile.pixelRatio, devicePixelRatio()));
    renderer.shadowMap.enabled = profile.shadows;
    renderer.toneMappingExposure = profile.exposure ?? BASE_EXPOSURE;
    if (view.sun?.shadow) {
      view.sun.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      view.sun.shadow.map?.dispose();
      view.sun.shadow.map = null;
    }
  }
  setPostFX(profile.bloom);
  setBloom(profile.bloomSettings || DEFAULT_BLOOM);
  adaptive.report = buildAdaptiveReport();
  if (persist) savePrefs();
  emit('render:profile', { id: profile.id, profile });
  return profile;
}

/* ------------------------------------------------------------------ *
 * Adaptive pixel ratio (W2-39)
 * ------------------------------------------------------------------ */

function buildAdaptiveReport(patch = {}) {
  const profile = currentRenderProfile();
  return {
    enabled: app.settings.adaptivePixelRatio !== false,
    base: Math.max(0.5, Number(app.settings.pixelRatio) || 1),
    ratio: adaptive.ratio,
    targetMs: profile.targetMs ?? 16.7,
    frameCap: app.settings.frameCap || 0,
    ...patch,
  };
}

export function adaptivePixelRatioReport() {
  return adaptive.report || buildAdaptiveReport();
}

/**
 * Feed one measured frame time into the adaptive controller. Changes are rate
 * limited so a single heavy frame cannot cause visible resolution pumping.
 */
export function syncAdaptivePixelRatio(renderMs, { now = Date.now() } = {}) {
  if (app.settings.adaptivePixelRatio === false || !view.renderer) {
    adaptive.report = buildAdaptiveReport({ enabled: false });
    return adaptive.report;
  }
  const report = buildAdaptiveReport();
  const base = report.base;
  const current = adaptive.ratio ?? clampPixelRatio(base, devicePixelRatio());
  const next = adaptivePixelRatio({ current, renderMs, targetMs: report.targetMs, min: Math.min(base, 0.5), max: base });
  if (next !== current && now - adaptive.lastChange >= ADAPTIVE_INTERVAL_MS) {
    adaptive.ratio = next;
    adaptive.lastChange = now;
    view.renderer.setPixelRatio(clampPixelRatio(next, devicePixelRatio()));
  }
  adaptive.report = buildAdaptiveReport({
    enabled: true,
    ratio: Math.round((adaptive.ratio ?? current) * 100) / 100,
    measuredMs: Math.round(Number(renderMs) * 10) / 10,
  });
  return adaptive.report;
}

export function initAdaptivePixelRatio() {
  if (adaptive.bound) return adaptivePixelRatioReport();
  adaptive.bound = true;
  on('viewport:stats', ({ ms }) => syncAdaptivePixelRatio(ms));
  return adaptivePixelRatioReport();
}
