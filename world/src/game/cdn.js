/**
 * Standalone-game CDN policy (W5-30/W5-31). Three is version-pinned and the
 * controller tries a second pinned CDN before showing the load error. A true
 * offline file still needs the runtime cached locally; this manifest records
 * exactly what has to be cached.
 */
export const GAME_THREE_VERSION = '0.160.0';
export const GAME_CDN_SOURCES = Object.freeze([
  {
    id: 'esmsh',
    module: `https://esm.sh/three@${GAME_THREE_VERSION}`,
    loader: `https://esm.sh/three@${GAME_THREE_VERSION}/examples/jsm/loaders/GLTFLoader.js`,
  },
  {
    id: 'jsdelivr',
    module: `https://cdn.jsdelivr.net/npm/three@${GAME_THREE_VERSION}/+esm`,
    loader: `https://cdn.jsdelivr.net/npm/three@${GAME_THREE_VERSION}/examples/jsm/loaders/GLTFLoader.js/+esm`,
  },
]);

export function gameCdnManifest({ offline = false } = {}) {
  return {
    threeVersion: GAME_THREE_VERSION,
    sources: GAME_CDN_SOURCES.map(({ id, module, loader }) => ({ id, module, loader })),
    offline: {
      selfContainedScene: true,
      selfContainedController: true,
      selfContainedRuntime: Boolean(offline),
      requiresRuntimeCache: !offline,
      note: offline
        ? 'The scene, controller and pinned Three runtime are embedded; the exported file runs without network access.'
        : 'The scene and controller are embedded; the pinned Three runtime is fetched from the first available CDN and must be cached by the host for offline play.',
    },
  };
}

export function resolveGameCdn(available = {}) {
  const source = GAME_CDN_SOURCES.find((entry) => available[entry.id] !== false) || null;
  return source ? { ok: true, ...source } : { ok: false, message: 'No pinned Three CDN source is available.' };
}
