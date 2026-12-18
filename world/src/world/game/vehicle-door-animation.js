/**
 * TGG Vehicle Reality — door animation and entry/exit.
 *
 * Hinged doors open and close with a spring-damped ease (0.4 s open, 0.5 s
 * close), driven by the session's entry/exit input. Door state is snapshottable
 * for saves and restorable on reload. Multiple doors per vehicle are supported
 * (driver, passenger, rear, cargo), each with its own hinge side and open
 * angle.
 *
 * Presentation only: the session still moves the player body through the
 * opening. This module rotates the door group and reports the open amount.
 */
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const OPEN_RATE = 2.5;   // ~0.4 s to open
const CLOSE_RATE = 2.0;  // ~0.5 s to close

/** One door's animated state. */
function makeDoorState({ id, group, sign = 1, openAngle = 1.4, axis = 'y' }) {
  return {
    id,
    group,
    axis:axis==='x'?'x':'y',
    rest:group.rotation[axis==='x'?'x':'y'],
    sign: Math.sign(sign) || 1,
    angle: Math.abs(Number(openAngle)) || 1.4,
    open: 0,
    target: 0,
  };
}

/** Build a door controller for one vehicle. `doors` is { id: { group, sign, openAngle } }. */
export function createDoorController(doors) {
  const states = new Map();
  for (const [id, d] of Object.entries(doors || {})) {
    if (!d?.group) continue;
    states.set(id, makeDoorState({ id, ...d }));
  }

  return {
    states,
    /** Advance one frame. Returns true when any door moved. */
    update(delta) {
      const dt = clamp(Number(delta) || 0, 0, 0.1);
      if (!dt) return false;
      let moved = false;
      for (const state of states.values()) {
        if (state.open === state.target) continue;
        const rate = state.target > state.open ? OPEN_RATE : CLOSE_RATE;
        const step = rate * dt;
        if (Math.abs(state.target - state.open) <= step) {
          state.open = state.target;
        } else {
          state.open += Math.sign(state.target - state.open) * step;
        }
        state.group.rotation[state.axis] = state.rest + state.sign * state.angle * state.open;
        moved = true;
      }
      return moved;
    },
    open(id) {
      const state = states.get(id);
      if (!state) return false;
      state.target = 1;
      return true;
    },
    close(id) {
      const state = states.get(id);
      if (!state) return false;
      state.target = 0;
      return true;
    },
    closeAll() {
      for (const state of states.values()) state.target = 0;
    },
    amount(id) {
      return states.get(id)?.open ?? 0;
    },
    isOpen(id) {
      return states.get(id)?.open >= 0.95;
    },
    isClosed(id) {
      return states.get(id)?.open <= 0.05;
    },
    /** Snapshot for save/restore. */
    snapshot() {
      const result = {};
      for (const [id, state] of states) result[id] = state.open;
      return result;
    },
    /** Restore from snapshot. */
    restore(snapshot) {
      for (const [id, open] of Object.entries(snapshot || {})) {
        const state = states.get(id);
        if (state) state.target = Math.max(0, Math.min(1, Number(open)));
      }
    },
    doorIds() {
      return [...states.keys()];
    },
  };
}
