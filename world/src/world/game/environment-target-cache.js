/**
 * Own filtered environment targets for one renderer (never source textures
 * or the PMREM generator). Bind a replacement before freeing any old target.
 */
export function createEnvironmentTargetCache(capacity = 1) {
  const targets = new Map();
  let active;
  let closed = false;
  let limit = 1;
  const trim = () => {
    for (const [key, target] of targets) {
      if (targets.size <= limit) break;
      if (key === active) continue;
      targets.delete(key);
      target.dispose?.();
    }
  };
  const setCapacity = (value) => {
    limit = value === 2 ? 2 : 1;
    trim();
  };
  setCapacity(capacity);
  return {
    setCapacity,
    select(key, allocate, bind) {
      if (closed) return false;
      const previous = targets.get(key);
      const target = previous ?? allocate();
      try {
        bind(target.texture);
      } catch (error) {
        if (!previous) target.dispose?.();
        throw error;
      }
      targets.delete(key);
      targets.set(key, target);
      active = key;
      trim();
      return true;
    },
    dispose() {
      if (closed) return;
      closed = true;
      active = undefined;
      for (const target of targets.values()) target.dispose?.();
      targets.clear();
    },
  };
}
