/**
 * TGG Android Performance — asset streamer.
 *
 * Distance-based loading and unloading of scene assets so a lower-end phone
 * never holds more in GPU memory than the area around the player actually
 * needs. The streamer is pure data plus callbacks: it tracks which assets are
 * "near" (loaded), "far" (unloaded) and never-loaded, and reports the memory
 * cost of each tier so the renderer can step down quality before memory runs
 * out.
 *
 * No three.js import — testable in Node.
 */

/** A streamed asset: its loading cost and the distance it becomes active at. */
export class StreamedAsset {
  constructor({ id, loadFn, unloadFn, nearDistance = 60, farDistance = 120, costMb = 4 }) {
    this.id = id;
    this.loadFn = typeof loadFn === 'function' ? loadFn : null;
    this.unloadFn = typeof unloadFn === 'function' ? unloadFn : null;
    this.nearDistance = Number(nearDistance) || 60;
    this.farDistance = Number(farDistance) || 120;
    this.costMb = Number(costMb) || 4;
    this.state = 'unloaded'; // 'unloaded' | 'loading' | 'loaded' | 'unloading'
    this.promise = null;
  }

  /** Distance-based state for a player position. Called every frame. */
  update(distance) {
    if (distance <= this.nearDistance && this.state !== 'loaded') {
      this.state = 'loaded';
      if (this.loadFn) {
        try { this.loadFn(); } catch { /* load errors never stop the frame */ }
      }
      return 'loaded';
    }
    if (distance > this.farDistance && this.state === 'loaded') {
      this.state = 'unloaded';
      if (this.unloadFn) {
        try { this.unloadFn(); } catch { /* unload errors never stop the frame */ }
      }
      return 'unloaded';
    }
    return this.state;
  }
}

/**
 * The streamer: a registry of StreamedAssets keyed by id, updated against the
 * player's position each frame. Reports total loaded cost in MB.
 */
export function createAssetStreamer() {
  const assets = new Map();
  let loadedMb = 0;

  return {
    /** Register an asset to be streamed by distance from the player. */
    register(asset) {
      assets.set(asset.id, asset);
      return asset;
    },

    /** Get a registered asset by id. */
    get(id) {
      return assets.get(id) || null;
    },

    /** Unregister and unload an asset. */
    unregister(id) {
      const asset = assets.get(id);
      if (!asset) return false;
      if (asset.state === 'loaded' && asset.unloadFn) {
        try { asset.unloadFn(); } catch {}
        loadedMb = Math.max(0, loadedMb - asset.costMb);
      }
      assets.delete(id);
      return true;
    },

    /** Update every asset against the player's distance (metres). Call once per frame. */
    update(playerX, playerZ) {
      loadedMb = 0;
      const justLoaded = [];
      const justUnloaded = [];
      for (const asset of assets.values()) {
        const dx = asset._x !== undefined ? playerX - asset._x : 0;
        const dz = asset._z !== undefined ? playerZ - asset._z : 0;
        const distance = Math.hypot(dx, dz);
        const next = asset.update(distance);
        if (next === 'loaded') { loadedMb += asset.costMb; justLoaded.push(asset.id); }
        if (next === 'unloaded' && asset.state === 'unloaded') justUnloaded.push(asset.id);
      }
      return { loadedMb, justLoaded, justUnloaded, count: assets.size };
    },

    /** Place an asset at a world position for distance-based streaming. */
    place(id, x, z) {
      const asset = assets.get(id);
      if (asset) { asset._x = x; asset._z = z; }
    },

    /** Total loaded cost in MB. */
    get loadedCostMb() {
      return loadedMb;
    },

    /** All asset ids currently loaded. */
    get loadedIds() {
      return [...assets.values()].filter((a) => a.state === 'loaded').map((a) => a.id);
    },
  };
}

/** Default streamed-asset budgets per quality profile (MB). */
export const STREAM_BUDGETS = Object.freeze({
  'pc-ultra': 512,
  'pc-high': 320,
  'mobile-balanced': 160,
  'mobile-low': 96,
});

/** The stream budget for a profile, or null when unknown. */
export function streamBudgetFor(profile) {
  return STREAM_BUDGETS[profile] ?? null;
}
