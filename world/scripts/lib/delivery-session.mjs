/**
 * TGG World — QA hook: the Builder's in-game delivery as a headless measurement.
 *
 * The live drive gate can prove a delivery was `placed: true`, but only in a
 * running browser. This module builds the same session the game builds
 * (`createSession`) on a stubbed host — a localStorage-sized storage object and a
 * DOM stub — and runs `debugDeliverWorldPackage` through the real delivery,
 * placement, storage and mount code. What it reports is read back from the
 * session and from storage afterwards, not from the call's return value alone:
 *
 *   - the layout document under `PLACEMENT_KEY` holds one placement, pinned to
 *     the delivered version, carrying the package hash;
 *   - the placement is mounted in the session's scene;
 *   - nothing was left in the staging map, which is what "staged" meant;
 *   - a fresh session with the same storage restores and mounts the placement.
 */

import { PLACEMENT_KEY, readPlacementState } from '../../src/world/game/asset-placement.js';
import { createDeliveryStore, memoryBackend } from '../../src/world/builder/delivery-store.js';
import { createEngine } from '../../src/world/game/engine.js';
import { createCareerSave } from '../../src/world/save.js';

/** The browser globals the session touches at construction, stubbed minimally. */
export function installSessionHost({ storage = memoryStorage(), document = null } = {}) {
  const previous = new Map();
  const set = (key, value) => {
    previous.set(key, Object.prototype.hasOwnProperty.call(globalThis, key) ? globalThis[key] : undefined);
    globalThis[key] = value;
  };
  const doc = document || domStub(storage);
  set('localStorage', storage);
  set('document', doc);
  // The session listens on `window`; a stub with no-op listeners keeps that
  // wiring exercised without a real event target.
  set('window', {
    addEventListener() {},
    removeEventListener() {},
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    localStorage: storage,
    document: doc,
  });
  set('requestAnimationFrame', () => 1);
  set('cancelAnimationFrame', () => {});
  return {
    storage,
    document: doc,
    restore() {
      previous.forEach((value, key) => {
        if (value === undefined) delete globalThis[key];
        else globalThis[key] = value;
      });
      previous.clear();
    },
  };
}

/** Every audio method the session calls, as a no-op. */
export function silentAudio() {
  const sound = () => ({ play() {}, stop() {}, setVolume() {}, fade() {}, dispose() {}, isPlaying: false });
  return new Proxy(
    {},
    {
      get(_target, key) {
        if (key === 'then') return undefined;
        return sound;
      },
    },
  );
}

/** Any HUD method, as a no-op; the session reads state back as off. */
export function silentHud() {
  return new Proxy(
    {},
    {
      get(_target, key) {
        if (key === 'then') return undefined;
        if (String(key).startsWith('phoneOpen')) return false;
        return () => {};
      },
    },
  );
}

/** A `Storage` with the same synchronous semantics, and a read-only view of it. */
export function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(String(key), String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    clear: () => map.clear(),
  };
}

/**
 * A DOM stub wide enough for `createSession` to build and for the HUD to draw a
 * toast. Every element answers the element interface the UI code uses; anything
 * unhandled is a no-op rather than a crash, because the measurement is about the
 * layout, not the picture.
 */
function domStub(storage) {
  const make = (tag = 'div') => {
    const element = {
      tagName: String(tag).toUpperCase(),
      style: {},
      dataset: {},
      children: [],
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      attributes: {},
      innerHTML: '',
      textContent: '',
      value: '',
      appendChild(child) {
        children.push(child);
        return child;
      },
      removeChild(child) {
        const index = children.indexOf(child);
        if (index >= 0) children.splice(index, 1);
        return child;
      },
      remove() {},
      setAttribute(name, value) {
        this.attributes[name] = String(value);
      },
      getAttribute(name) {
        return this.attributes[name] ?? null;
      },
      addEventListener() {},
      removeEventListener() {},
      querySelector: () => null,
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      getContext: () => null,
      focus() {},
      blur() {},
      click() {},
    };
    const children = element.children;
    const childrenAlias = children;
    Object.defineProperty(element, 'childNodes', { get: () => childrenAlias });
    Object.defineProperty(element, 'firstChild', { get: () => childrenAlias[0] ?? null });
    return element;
  };
  const body = make('body');
  const doc = {
    defaultView: globalThis,
    body,
    head: make('head'),
    documentElement: make('html'),
    baseURI: 'http://127.0.0.1/',
    activeElement: body,
    pointerLockElement: null,
    visibilityState: 'visible',
    createElement: (tag) => make(tag),
    createElementNS: (_ns, tag) => make(tag),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    exitPointerLock() {},
    requestPointerLock() {},
    hasFocus: () => false,
    localStorage: storage,
  };
  // The paused first frame a session paints must not run the game loop.
  return doc;
}

/** Whichever name the session exposes its delivery hook under. */
const DELIVER_HOOKS = ['debugDeliverWorldPackage', 'debugDeliver', 'deliverWorldPackage'];

/**
 * What one saved placement record says, as a fresh session would read it — the
 * durable thing a reload rebuilds from, not the object the delivery returned.
 */
export function savedRecord(storage) {
  const read = readPlacementState(storage?.getItem?.(PLACEMENT_KEY) ?? null);
  return { ok: read.ok, reason: read.reason, state: read.state, placements: read.state.placements };
}

/**
 * Boot a session on the shared storage. A delivery store backend is passed in so
 * two sessions in one test share the delivered bytes the way two page loads
 * share IndexedDB.
 */
export async function bootSession({ storage, backend = memoryBackend(), engine = null }) {
  const { createSession } = await import('../../src/world/game/session.js');
  const session = await createSession({
    // An injected engine exists so the rest of the session runs unchanged.
    engine:
      engine ||
      createEngine({
        profile: 'pc',
        headless: true,
        container: { clientWidth: 1280, clientHeight: 720 },
      }),
    audio: silentAudio(),
    hud: silentHud(),
    container: { clientWidth: 1280, clientHeight: 720, appendChild() {} },
    deliveryStore: createDeliveryStore({ backend }),
    // A fresh save, exactly as a new career would have it.
    save: createCareerSave({ now: 1000 }).save,
    // The audio bed and the HUD are not what this measures; stand-ins answer the
    // same interface so the session can start, tear down and toast.
    audio: silentAudio(),
    hud: silentHud(),
  });
  if (!session || typeof session !== 'object') throw new Error('createSession returned no session');
  return session;
}

/**
 * Session A: deliver through the Builder's own hook, then read the layout back
 * from storage and the mounts back from the scene. Session B: a second boot on
 * the same storage and the same delivery bytes, which is a reload.
 */
export async function measureDelivery({ text, placement = null, storage = memoryStorage(), backend = memoryBackend() } = {}) {
  const host = installSessionHost({ storage });
  try {
    const session = await bootSession({ storage, backend });
    const hookName = DELIVER_HOOKS.find((name) => typeof session[name] === 'function');
    if (!hookName) throw new Error(`the session exposes none of ${DELIVER_HOOKS.join(', ')}`);
    const result = await session[hookName](text, placement);
    const delivered = {
      result,
      hookName,
      saved: savedRecord(storage),
      mounted: session.debugPlacedAssets?.() ?? null,
      stream: session.debugStreamPlacements?.() ?? null,
    };
    session.destroy?.();

    // A reload: the delivery bytes are read back from the store, and the layout
    // from storage, then mounted by the same restore the game runs at boot.
    const reloaded = await bootSession({ storage, backend });
    const restore = await reloaded.restoreWorldLibrary?.();
    const after = {
      restore,
      saved: savedRecord(storage),
      mounted: reloaded.debugPlacedAssets?.() ?? null,
      library: reloaded.worldAssetLibrary?.() ?? null,
    };
    reloaded.destroy?.();
    return { delivered, after, storage };
  } finally {
    host.restore();
  }
}
