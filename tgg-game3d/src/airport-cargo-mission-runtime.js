import * as THREE from 'three';
import { CargoVan } from './cargo-van.js';
import { createAirportCargoEnvironment } from './airport-cargo-environment.js';
import {
  advanceCargoMission,
  cargoMissionObjective,
  createCargoMissionState,
} from './cargo-mission.js';
import { interactWithCargoMission } from './cargo-mission-interactions.js';
import {
  loadCargoMissionProgress,
  saveCargoMissionProgress,
} from './cargo-mission-progress.js';

const DEFAULT_HQ = Object.freeze({ x: 0, z: 0 });
const DEFAULT_HQ_RADIUS = 12;

/**
 * Compose the airport environment, cargo van and campaign state machine.
 *
 * Progress uses its own versioned storage key; the timed coupe demo's save is
 * never read or written here. Resumes from the last completed mission checkpoint.
 */
export function createAirportCargoMissionRuntime({
  scene,
  canOccupy = () => true,
  hq = DEFAULT_HQ,
  hqRadius = DEFAULT_HQ_RADIUS,
  storage = null,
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
  const loaded = loadCargoMissionProgress(storage);
  let state = loaded.state;
  let saveStatus = loaded.status;
  const writable = loaded.writable;
  const hqPoint = new THREE.Vector3(hq.x, 0, hq.z);
  let disposed = false;

  function checkpointForStage(stage) {
    if (stage === 'deliver-to-airport') return environment.zones.cargoPickup.center;
    if (stage === 'return-van') return environment.zones.freightHandoff.center;
    return hq;
  }

  const checkpoint = checkpointForStage(state.stage);
  van.reset(checkpoint.x, checkpoint.z, Math.PI);
  scene.add(environment.group, van.group);

  function persist() {
    if (!writable && saveStatus !== 'unavailable') {
      saveStatus = 'read-only';
      return saveStatus;
    }
    // Storage failure is session-only, not a newer-schema lockout.
    saveStatus = saveCargoMissionProgress(storage, state, { writable: true });
    return saveStatus;
  }

  function snapshot() {
    return Object.freeze({
      state: structuredClone(state),
      objective: cargoMissionObjective(state),
      vanPosition: Object.freeze({ x: van.pos.x, z: van.pos.z }),
      saveStatus,
      writable,
    });
  }

  function collectVan() {
    if (disposed) return { changed: false, state, reason: 'disposed' };
    const result = advanceCargoMission(state, 'van-collected');
    if (result.changed) {
      state = result.state;
      persist();
    }
    return { ...result, objective: cargoMissionObjective(state), saveStatus };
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
    if (result.changed) {
      state = result.state;
      persist();
    }
    return { ...result, objective: cargoMissionObjective(state), saveStatus };
  }

  function reset() {
    if (disposed) return { changed: false, reason: 'disposed' };
    if (!writable && saveStatus !== 'unavailable') {
      return { changed: false, reason: 'read-only', saveStatus };
    }
    state = createCargoMissionState();
    van.reset(hq.x, hq.z, Math.PI);
    persist();
    return { changed: true, state: structuredClone(state), saveStatus };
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
    reset,
    dispose,
  });
}
