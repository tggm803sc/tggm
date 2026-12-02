import * as THREE from 'three';
import { CargoVan } from './cargo-van.js';
import { createAirportCargoEnvironment } from './airport-cargo-environment.js';
import {
  advanceCargoMission,
  cargoMissionObjective,
  createCargoMissionState,
} from './cargo-mission.js';
import { interactWithCargoMission } from './cargo-mission-interactions.js';

const DEFAULT_HQ = Object.freeze({ x: 0, z: 0 });
const DEFAULT_HQ_RADIUS = 12;

/**
 * Compose the airport environment, cargo van and campaign state machine.
 *
 * This runtime is deliberately opt-in: the timed coupe demo keeps its current
 * start flow and save schema. A future campaign screen can mount this runtime
 * without changing the existing Act I drive.
 */
export function createAirportCargoMissionRuntime({
  scene,
  canOccupy = () => true,
  hq = DEFAULT_HQ,
  hqRadius = DEFAULT_HQ_RADIUS,
} = {}) {
  if (!scene || typeof scene.add !== 'function' || typeof scene.remove !== 'function') {
    throw new TypeError('A Three.js scene with add/remove methods is required');
  }
  if (!Number.isFinite(hq?.x) || !Number.isFinite(hq?.z)) {
    throw new TypeError('TGG HQ must have finite world coordinates');
  }
  if (!Number.isFinite(hqRadius) || hqRadius <= 0) {
    throw new TypeError('HQ interaction radius must be positive');
  }

  const environment = createAirportCargoEnvironment();
  const van = new CargoVan(canOccupy);
  const state = createCargoMissionState();
  const hqPoint = new THREE.Vector3(hq.x, 0, hq.z);
  let disposed = false;

  van.reset(hq.x, hq.z, Math.PI);
  scene.add(environment.group, van.group);

  function snapshot() {
    return Object.freeze({
      state: structuredClone(state),
      objective: cargoMissionObjective(state),
      vanPosition: Object.freeze({ x: van.pos.x, z: van.pos.z }),
    });
  }

  function collectVan() {
    if (disposed) return { changed: false, state, reason: 'disposed' };
    const result = advanceCargoMission(state, 'van-collected');
    if (result.changed) Object.assign(state, result.state);
    return { ...result, objective: cargoMissionObjective(state) };
  }

  function updateInteraction() {
    if (disposed) return { changed: false, state, reason: 'disposed' };
    const atHq = Math.hypot(van.pos.x - hqPoint.x, van.pos.z - hqPoint.z) <= hqRadius;
    const result = interactWithCargoMission({
      state,
      position: van.pos,
      zones: environment.zones,
      vehicleType: 'cargo-van',
      atTggHq: atHq,
    });
    if (result.changed) Object.assign(state, result.state);
    return { ...result, objective: cargoMissionObjective(state) };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(environment.group, van.group);
    environment.dispose();
    van.group.traverse((object) => {
      if (object.isMesh) {
        object.geometry.dispose();
        if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
        else object.material.dispose();
      }
    });
  }

  return Object.freeze({
    van,
    environment,
    snapshot,
    collectVan,
    updateInteraction,
    dispose,
  });
}
