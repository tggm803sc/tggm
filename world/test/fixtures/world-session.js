/**
 * A headless TGG World session for tests.
 *
 * Node has no WebGL context, so the engine is a stub carrying only what the
 * scene builders and the camera touch. Everything else on the path is real:
 * the session, the scene builders, the save layer, the phone and opportunity
 * wiring. The HUD and audio doubles record what the player would have seen.
 */
import * as THREE from 'three';

import { createSession } from '../../src/world/game/session.js';
import { createPerformanceBudget } from '../../src/world/game/performance-budget.js';

/** A renderer-free engine: everything the scene builders and camera touch. */
export function stubEngine(dom, { profile = 'mobile' } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a0d14');
  scene.fog = new THREE.Fog('#0a0d14', 20, 200);
  // The engine's measured counters, as the real one reports them. Nothing is
  // rendered headlessly, so they stay at zero — the budget still has to carry
  // them, and the session still has to register its real actor counts.
  const renderInfo = { calls: 0, triangles: 0, textures: 0, geometries: 0, programs: 0 };
  let budgetCounts = () => ({ mixers: 0, actors: 0 });
  return {
    scene,
    camera: new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 400),
    profile,
    settings: { shadows: false, drawDistance: 120, propDensity: 0.2, reducedMotion: true },
    renderer: { domElement: dom.createElement('div') },
    renderInfo,
    get adaptiveScale() {
      return 1;
    },
    get stats() {
      return { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0 };
    },
    get budget() {
      const counts = budgetCounts() || {};
      return createPerformanceBudget({
        profile,
        measured: {
          drawCalls: renderInfo.calls,
          triangles: renderInfo.triangles,
          textures: renderInfo.textures,
          mixers: Number(counts.mixers) || 0,
          actors: Number(counts.actors) || 0,
        },
        baseline: null,
        fps: 0,
      });
    },
    setBudgetCounts(source) {
      budgetCounts = typeof source === 'function' ? source : () => ({ mixers: 0, actors: 0 });
    },
    resetBudget() {},
    applyWeather() {},
    applyHour() {},
    // Records what the session asked for: a display-profile request that
    // normalises away to `auto` used to reach the renderer as the same id
    // every time, which is exactly the bug this capture catches.
    appliedProfiles: [],
    applyProfile(next) {
      if (next) this.appliedProfiles.push(next);
      return { id: next || profile };
    },
    disposeScene() {},
    stop() {},
  };
}

/**
 * Build a session on the stub engine. `answers` feeds successive
 * `hud.playDialogue` calls; `callbacks` are the real session callbacks.
 * `saves` records every save the session hands the HUD, so `live()` is the
 * save the player would be looking at.
 */
export function createHeadlessSession({ dom, save, callbacks = {}, answers = [], displayProfile = 'mobile' }) {
  const toasts = [];
  const tutorials = [];
  const prompts = [];
  const saves = [];
  const dialogues = [];
  const hud = {
    state: {},
    phoneOpen: false,
    dialogueOpen: false,
    paused: false,
    touchState: {},
    cancelDialogue() {},
    hideComplete() {},
    showToast(message) {
      toasts.push(String(message));
    },
    showTutorial(message) {
      tutorials.push(String(message));
    },
    showSubtitle() {},
    setMission() {},
    setMissions() {},
    setContacts() {},
    setTimer() {},
    setSave(next) {
      saves.push(next);
    },
    setPhoneData() {},
    refreshPhone() {},
    drawMinimap() {},
    setPrompt(next) {
      prompts.push(next);
    },
    showComplete() {},
    togglePhone() {},
    playDialogue: async (args) => {
      dialogues.push(args);
      return answers.length ? answers.shift() : null;
    },
    choose: async (args) => {
      dialogues.push(args);
      return answers.length ? answers.shift() : null;
    },
  };
  const audio = {
    setWeather() {},
    startAmbience() {},
    stopAmbience() {},
    startEngine() {},
    stopEngine() {},
    engineSpeed() {},
    cargoLatch() {},
    door() {},
    success() {},
    fail() {},
    blip() {},
    unlock() {},
    step() {},
  };
  // Everything a scene mounts on top of the world (the sequencer) goes here,
  // so a test can read the panel the player would be looking at.
  const container = dom.createElement('div');
  hud.overlayRoot = container;
  const engine = stubEngine(dom, { profile: displayProfile });
  const session = createSession({
    container,
    hud,
    audio,
    save,
    displayProfile,
    engine,
    callbacks,
  });
  const live = () => [...saves].reverse().find(Boolean) ?? save;
  return { session, hud, audio, engine, container, toasts, tutorials, prompts, saves, dialogues, live };
}
