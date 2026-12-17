/**
 * TGG Android Performance — object pool.
 *
 * Reusable pools for short-lived objects (raindrops, particles, temporary
 * vector math, collision hits) so a lower-end phone avoids garbage-collection
 * pauses that break 30 FPS. Each pool pre-allocates a fixed number of objects
 * and recycles them through acquire/release.
 *
 * Pool items are plain objects with a `reset()` method the caller implements.
 * Pools are DOM-free and renderer-free, so they test cleanly in Node.
 */

/** One pool of reusable objects. */
export class ObjectPool {
  constructor({ create, reset, max = 256, warm = 0 } = {}) {
    this.create = typeof create === 'function' ? create : () => ({});
    this.reset = typeof reset === 'function' ? reset : () => {};
    this.max = Math.max(1, Math.floor(max));
    this.available = [];
    this.inUse = new Set();
    this.acquires = 0;
    this.releases = 0;
    this.peak = 0;

    for (let i = 0; i < Math.min(warm, this.max); i += 1) {
      this.available.push(this.create());
    }
  }

  /** Take an object from the pool, creating one if none are available (up to max). */
  acquire() {
    let item;
    if (this.available.length > 0) {
      item = this.available.pop();
    } else if (this.inUse.size < this.max) {
      item = this.create();
    } else {
      return null; // Pool exhausted: caller must degrade gracefully.
    }
    this.inUse.add(item);
    this.acquires += 1;
    const n = this.inUse.size;
    if (n > this.peak) this.peak = n;
    return item;
  }

  /** Return an object to the pool. Its reset() is called before reuse. */
  release(item) {
    if (!item || !this.inUse.has(item)) return false;
    this.inUse.delete(item);
    try { this.reset(item); } catch { /* reset must not throw */ }
    this.available.push(item);
    this.releases += 1;
    return true;
  }

  /** Release every in-use object back to the pool. */
  drain() {
    for (const item of [...this.inUse]) this.release(item);
  }

  /** Drain and clear the pool entirely. */
  dispose() {
    this.drain();
    this.available.length = 0;
  }

  get availableCount() {
    return this.available.length;
  }

  get inUseCount() {
    return this.inUse.size;
  }

  get stats() {
    return {
      max: this.max,
      available: this.availableCount,
      inUse: this.inUseCount,
      peak: this.peak,
      acquires: this.acquires,
      releases: this.releases,
      exhausted: this.acquires > 0 && this.inUse.size >= this.max,
    };
  }
}

/** A pool manager that holds named pools and reports aggregate stats. */
export function createPoolManager() {
  const pools = new Map();

  return {
    /** Create or get a named pool. */
    pool(name, options) {
      let p = pools.get(name);
      if (!p) {
        p = new ObjectPool(options);
        pools.set(name, p);
      }
      return p;
    },

    /** Get an existing pool by name. */
    get(name) {
      return pools.get(name) || null;
    },

    /** Drain all pools. */
    drainAll() {
      for (const p of pools.values()) p.drain();
    },

    /** Dispose all pools. */
    disposeAll() {
      for (const p of pools.values()) p.dispose();
      pools.clear();
    },

    /** Aggregate stats across all pools. */
    stats() {
      const out = { pools: 0, inUse: 0, available: 0, peak: 0, acquires: 0, releases: 0 };
      for (const p of pools.values()) {
        const s = p.stats;
        out.pools += 1;
        out.inUse += s.inUse;
        out.available += s.available;
        out.peak += s.peak;
        out.acquires += s.acquires;
        out.releases += s.releases;
      }
      return out;
    },
  };
}

/**
 * A vector3-style pool for temporary math objects. Use this instead of
 * `new THREE.Vector3()` inside per-frame loops on mobile.
 */
export function createVectorPool(max = 512) {
  const manager = createPoolManager();
  const pool = manager.pool('vec3', {
    create: () => ({ x: 0, y: 0, z: 0 }),
    reset: (v) => { v.x = 0; v.y = 0; v.z = 0; },
    max,
    warm: Math.min(max, 64),
  });
  return { pool, manager };
}
