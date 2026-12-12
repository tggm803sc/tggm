/**
 * TGG Story Reality — story triggers.
 *
 * Event triggers that fire story moments when the player reaches a place,
 * completes an action, or the clock hits a time. Triggers are one-shot (fire
 * once) or recurring (fire every time conditions match). The session polls
 * `check(state)` each frame and runs the `onFire` callback when a trigger is
 * ready.
 *
 * Pure logic: positions and conditions are data, the callback is injected.
 */
export function storyTrigger({ id, once = true, condition, onFire, cooldownSeconds = 0 } = {}) {
  return {
    id: String(id),
    once: Boolean(once),
    condition,
    onFire,
    cooldownSeconds: Number(cooldownSeconds) || 0,
    fired: false,
    lastFire: -Infinity,
    ready(state, now) {
      if (this.once && this.fired) return false;
      if (now - this.lastFire < this.cooldownSeconds) return false;
      return Boolean(this.condition(state));
    },
    fire(state, now) {
      if (!this.ready(state, now)) return false;
      this.fired = true;
      this.lastFire = now;
      if (this.onFire) this.onFire(state);
      return true;
    },
  };
}

/** A trigger manager: holds triggers and checks them each frame. */
export function buildTriggerManager() {
  const triggers = [];

  return {
    add(trigger) {
      triggers.push(trigger);
      return trigger;
    },
    remove(id) {
      const idx = triggers.findIndex((t) => t.id === id);
      if (idx >= 0) triggers.splice(idx, 1);
    },
    get(id) {
      return triggers.find((t) => t.id === id) || null;
    },
    /** Check all triggers against current state. Returns ids that fired. */
    check(state, now) {
      const fired = [];
      for (const t of triggers) {
        if (t.ready(state, now)) {
          t.fire(state, now);
          fired.push(t.id);
        }
      }
      return fired;
    },
    /** Snapshot for save. */
    snapshot() {
      return triggers.map((t) => ({ id: t.id, fired: t.fired, lastFire: t.lastFire }));
    },
    /** Restore from snapshot. */
    restore(snapshot) {
      for (const entry of snapshot || []) {
        const t = this.get(entry.id);
        if (t) { t.fired = entry.fired; t.lastFire = entry.lastFire; }
      }
    },
  };
}

/** Common conditions. */
export const conditions = {
  /** True when the player is within radius of a position. */
  nearPosition({ x, z, radius = 4 }) {
    return (state) => state.playerPos && Math.hypot(state.playerPos.x - x, state.playerPos.z - z) <= radius;
  },
  /** True when a mission is completed. */
  missionCompleted(missionId) {
    return (state) => state.career?.isMissionCompleted?.(missionId);
  },
  /** True when a career flag is set. */
  flagSet(flag) {
    return (state) => state.career?.hasFlag?.(flag);
  },
  /** True at or after an hour of day. */
  atHour(hour) {
    return (state) => {
      const h = state.hour ?? 0;
      return Math.floor(h) >= hour;
    };
  },
  /** True when the player has a vehicle. */
  hasVehicle(vehicleId) {
    return (state) => state.career?.hasVehicle?.(vehicleId);
  },
};
