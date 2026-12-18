/**
 * TGG Creative Universe — bootstrap.
 *
 * Order matters: the DOM shell comes first, the WebGL viewport second, and
 * only then the project is restored so every tool can rely on the scene,
 * environment and timeline already existing.
 */
import './styles.css';
import './visual-2027.css';
import { app, loadPrefs, on, savePrefs } from './core/state.js';
import { diagnosticsReport, recordDiagnostic } from './core/diagnostics.js';
import { fatalScreenHtml } from './ui/fatal-screen.js';
import { view, setPostFX, onFrame } from './core/scene.js';
import { loadAutosave, newProject, applyWorld, snapshot } from './core/project.js';
import { initEnvironment, tickEnvironment } from './vfx/environment.js';
import { initReflectionProbes } from './vfx/reflection-probes.js';
import { tickWeather } from './vfx/weather.js';
import { tickShaders } from './vfx/shaders.js';
import { initTimeline, applyAt } from './anim/timeline.js';
import { initSculpt } from './create/sculpt.js';
import { initTerrainLod, initTerrainSculpt } from './create/terrain.js';
import { buildShell, refreshAll } from './ui/shell.js';
import { buildViewport } from './ui/viewport.js';
import { initPanels } from './ui/panels.js';
import { mountModePanel } from './ui/modes.js';
import { ui } from './ui/state.js';
import { director, stopFilm } from './film/director.js';
import { game, stopGame } from './game/runtime.js';
import { closeActiveStudio } from './ui/studios.js';
import { applyRenderProfile, initAdaptivePixelRatio } from './create/render-profiles.js';
import { initBridgeHandshake } from './integrations/tgg.js';
import { installModelRegistryBridge } from './integrations/model-registry-bridge.js';
import { installRevisitConsent } from './ui/revisit-consent.js';
import { installUnloadGuard } from './core/unload-guard.js';

function boot() {
  loadPrefs();

  const root = document.getElementById('app');
  const shell = buildShell(root);
  installRevisitConsent(document.body);
  installModelRegistryBridge();
  buildViewport(shell.stage);

  // Environment owns sky, ground, fog and the key/rim lights. It applies the
  // last-used preset, and the restored project re-applies its own env later.
  initEnvironment();
  initReflectionProbes();

  // Project persistence hooks. Without these, commit() never snapshots and
  // autosave never learns the scene is dirty.
  app.hooks.snapshot = snapshot;
  app.hooks.applyTimelineFrame = applyAt;

  initTimeline();
  initSculpt();
  initTerrainSculpt();
  initTerrainLod();
  onFrame((delta, elapsed) => {
    tickEnvironment(elapsed, delta);
    tickWeather(delta);
    tickShaders(elapsed);
  });
  on('project:restoring', () => {
    if (director.active) stopFilm();
    if (game.active) stopGame();
    if (ui.studio) closeActiveStudio();
  });
  on('project:autosave-failed', ({ error } = {}) => {
    recordDiagnostic('autosave', 'Autosave failed', error);
  });

  // Load the project before panels mount: inspectors and the storyboard read
  // the project model on their first render.
  const saved = loadAutosave();
  let restored = false;
  if (saved?.format === 'tgg-creative-universe') {
    try {
      applyWorld(saved, { preserveCamera: false });
      restored = true;
    } catch (err) {
      console.warn('[TGG] could not restore autosave, starting the demo instead', err);
    }
  }
  if (!restored) newProject({ demo: true });
  installUnloadGuard(window, { isDirty: () => Boolean(app.project?.dirty) });

  initPanels();

  // Preferences are loaded before the viewport exists, so apply what affects
  // the renderer now that it does.
  if (view.grid) view.grid.visible = app.settings.grid;
  applyRenderProfile(app.settings.renderProfile || 'auto', { persist: false });
  setPostFX(app.settings.bloom);
  initAdaptivePixelRatio();
  initBridgeHandshake();

  refreshAll();
  mountModePanel(document.getElementById('mode-panel'), ui.activeMode);

  app.ready = true;
  document.body.classList.add('ready');
  document.documentElement.dataset.app = 'tgg-creative-universe';

  const splash = document.getElementById('boot-splash');
  if (splash) {
    splash.classList.add('done');
    window.setTimeout(() => splash.remove(), 700);
  }

  if (!restored) {
    // The demo build is async; make sure the new scene is framed once it lands.
    window.addEventListener('tgg-demo-refreshed', () => refreshAll(), { once: true });
  } else {
    console.info('[TGG] restored autosaved universe:', app.project?.name);
  }
}

function fatal(err) {
  recordDiagnostic('fatal', 'Studio boot failed', err);
  console.error('[TGG] boot failed', err);
  const root = document.getElementById('app');
  if (!root) return;
  root.innerHTML = '';
  const panel = document.createElement('div');
  panel.className = 'fatal-screen';
  const diagnostics = diagnosticsReport({ boot: { message: String(err?.message || err).slice(0, 500) } });
  panel.innerHTML = fatalScreenHtml(err, { diagnostics });
  panel.querySelector('[data-fatal-reload]')?.addEventListener('click', () => location.reload());
  panel.querySelector('[data-fatal-copy]')?.addEventListener('click', async (event) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(diagnostics, null, 2));
      event.target.textContent = 'Diagnostics copied';
    } catch {
      event.target.textContent = 'Copy unavailable — open Diagnostics';
    }
  });
  root.appendChild(panel);
}

try {
  boot();
} catch (err) {
  fatal(err);
}

window.addEventListener('error', (event) => {
  if (!app.ready) return;
  recordDiagnostic('runtime-error', event.message || 'Runtime error', event.error);
  console.error('[TGG] runtime error', event.error || event.message);
});

window.addEventListener('unhandledrejection', (event) => {
  recordDiagnostic('unhandled-rejection', 'Unhandled promise rejection', event.reason);
  console.error('[TGG] unhandled promise rejection', event.reason);
});

// Preferences are small; persist viewport toggles even if a tool forgets.
window.addEventListener('pagehide', () => {
  try {
    savePrefs();
  } catch {
    // storage can be unavailable in private mode
  }
});

export {};
