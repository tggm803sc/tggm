/**
 * Shared hinged-door rig for TGG World vehicles.
 *
 * A vehicle builder registers one entry per hinged door on
 * `mesh.userData.doors`:
 *
 *   { group, sign, openAngle }
 *
 * `group` sits at the hinge with its children modelled relative to it, `sign`
 * is the rotation direction for that hinge and `openAngle` is the fully open
 * angle in radians. The cargo van registers none, so every call here is a
 * no-op for it. Vehicles with doors get the same motion, the same timing and
 * the same state snapshot without a vehicle-name branch.
 *
 * Doors are presentation only. They never own the player body; the session's
 * seat slide is still the thing that moves the driver through the opening.
 */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// About 0.4 s to open, 0.5 s to close: long enough to read, short enough that
// entering a car does not become a cutscene.
const OPEN_RATE = 2.5;
const CLOSE_RATE = 2.0;

export const DOOR_OPEN_SECONDS = 1 / OPEN_RATE;
export const DOOR_CLOSE_SECONDS = 1 / CLOSE_RATE;

function createController(mesh, doors) {
  const states = new Map();
  Object.entries(doors || {}).forEach(([id, door]) => {
    if (!door?.group) return;
    states.set(id, {
      id,
      group: door.group,
      sign: Number(door.sign) || 1,
      axis: door.axis==='x'?'x':'y',
      rest: door.group.rotation[door.axis==='x'?'x':'y'],
      angle: Number(door.openAngle) || 1,
      open: 0,
      target: 0,
    });
  });
  const controller = {
    states,
    update(delta) {
      const dt = clamp(Number(delta) || 0, 0, 0.1);
      if (!dt) return false;
      states.forEach((state) => {
        if (state.open === state.target) return;
        const rate = state.target > state.open ? OPEN_RATE : CLOSE_RATE;
        const step = rate * dt;
        if (Math.abs(state.target - state.open) <= step) {
          state.open = state.target;
        } else {
          state.open += Math.sign(state.target - state.open) * step;
        }
        if (state.group) state.group.rotation[state.axis] = state.rest + state.sign * state.angle * state.open;
      });
      return true;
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
      states.forEach((state) => { state.target = 0; });
    },
    amount(id) {
      return states.get(id)?.open ?? 0;
    },
    snapshot() {
      const result = {};
      states.forEach((state) => {
        result[state.id] = {
          open: Number(state.open.toFixed(3)),
          target: state.target,
          angle: Number((state.sign * state.angle * state.open).toFixed(3)),
        };
      });
      return result;
    },
    dispose() {
      states.clear();
      mesh.userData.doorController = null;
    },
  };
  mesh.userData.doorController = controller;
  return controller;
}

/** Get (or lazily create) the door controller for a vehicle mesh. */
export function createDoorController(mesh) {
  if (!mesh) return null;
  return mesh.userData.doorController || createController(mesh, mesh.userData.doors);
}

/** Advance every door one frame toward its target. */
export function updateVehicleDoors(mesh, delta) {
  return createDoorController(mesh)?.update(delta) ?? false;
}

export function openVehicleDoor(mesh, id) {
  return createDoorController(mesh)?.open(id) ?? false;
}

export function closeVehicleDoor(mesh, id) {
  return createDoorController(mesh)?.close(id) ?? false;
}

export function closeAllVehicleDoors(mesh) {
  createDoorController(mesh)?.closeAll();
}

/** QA-facing state: openness and the actual hinge rotation for every door. */
export function vehicleDoorState(mesh) {
  return createDoorController(mesh)?.snapshot() ?? {};
}
