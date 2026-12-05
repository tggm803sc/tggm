/**
 * Minimal browser shim for the persistence/history tests.
 *
 * The real project, timeline and storyboard modules are used. Only the browser
 * services they touch while saving (localStorage) and the viewport singleton
 * are supplied here, so the tests exercise the production code paths without
 * needing WebGL or a DOM.
 */
import * as THREE from 'three';
import { app } from '../src/core/state.js';
import { view } from '../src/core/scene.js';
import { player } from '../src/anim/timeline.js';
import { createCharacter } from '../src/character/humanoid.js';
import { initHistory, newProject, snapshot } from '../src/core/project.js';

class MemoryStorage {
  #items = new Map();

  getItem(key) {
    return this.#items.has(key) ? this.#items.get(key) : null;
  }

  setItem(key, value) {
    this.#items.set(String(key), String(value));
  }
}

function installBrowserShims() {
  if (typeof globalThis.CustomEvent === 'undefined') {
    globalThis.CustomEvent = class CustomEvent extends Event {
      constructor(type, init = {}) {
        super(type);
        this.detail = init.detail;
      }
    };
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: new MemoryStorage(),
    configurable: true,
    writable: true,
  });
}

/**
 * Reset the shared singletons and build a deterministic one-character,
 * one-clip, one-shot universe. History is initialized last, exactly as the
 * studio does after a project loads.
 */
export function setupStudio() {
  installBrowserShims();

  view.world = new THREE.Group();
  view.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
  view.camera.position.set(3.4, 2.4, 4.6);
  view.controls = { target: new THREE.Vector3(0, 1.05, 0) };
  view.transform = null;
  view.renderer = null;

  app.settings.autosave = false;
  app.hooks = { snapshot };

  newProject({ name: 'Regression Project', keepCamera: true });

  const char = createCharacter({ name: 'Nova', id: 'char_nova' });
  char.setExpression({ smile: 0.24, jaw: 0.05, browRaise: 0.1 });
  view.world.add(char.group);

  const baseClip = {
    id: 'clip_base',
    name: 'Base Clip',
    duration: 2,
    fps: 30,
    loop: true,
    tracks: [],
    source: 'manual',
  };
  app.project.clips.push(baseClip);
  app.clips = app.project.clips;
  app.project.activeClipId = baseClip.id;
  app.activeClipId = baseClip.id;
  player.clip = baseClip;
  player.duration = baseClip.duration;
  player.time = 0;
  player.playing = false;

  const baseShot = {
    id: 'shot_base',
    name: 'Base Shot',
    scene: 'TEST STAGE',
    duration: 2.5,
    camera: {
      from: { position: [3.4, 2.4, 4.6], target: [0, 1.05, 0] },
      to: { position: [2.8, 2, 4], target: [0, 1.05, 0] },
    },
    subjectId: char.id,
    clipId: baseClip.id,
    action: 'Idle',
    prompt: 'Baseline shot.',
    transition: 'cut',
  };
  app.project.film.shots.push(baseShot);

  initHistory();

  return { char, baseClip, baseShot };
}
