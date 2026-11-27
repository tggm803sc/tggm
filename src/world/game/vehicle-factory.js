/**
 * Vehicle assembly and cleanup.
 *
 * The factory is the only place that knows which builder belongs to a vehicle
 * id. Everything downstream reads the shared `userData` contract:
 *
 *   driverSeat, seats, paint, dashboard, controls, instruments,
 *   updateInstruments, cockpitHands, wheelGrips, pedalContacts, lights
 *
 * Both vehicles are procedural today. The factory still owns the lifecycle so
 * a future GLB-backed vehicle can load and dispose through the same path.
 */
import { makeVan } from './meshes.js';
import { makeSedan } from './sedan.js';
import { vehicleConfig, isVehicleType } from './vehicle-config.js';

const BUILDERS = Object.freeze({
  'cargo-van': makeVan,
  'performance-sedan': makeSedan,
});

/** Build one vehicle by id; unknown ids throw instead of becoming a van. */
export function buildVehicle(id, { paint = null } = {}) {
  if (!isVehicleType(id)) throw new Error(`Unknown vehicle type: ${id}`);
  const config = vehicleConfig(id);
  const builder = BUILDERS[id];
  if (!builder) throw new Error(`No builder registered for vehicle: ${id}`);
  const mesh = builder();
  mesh.name = config.meshName;
  mesh.userData.vehicleId = config.id;
  mesh.userData.vehicleConfig = config;
  if (paint && mesh.userData.paint) mesh.userData.paint.color.set(paint);
  return mesh;
}

/** Dispose a vehicle subtree after the scene has detached it. */
export function disposeVehicle(engine, mesh) {
  if (!mesh) return false;
  mesh.parent?.remove(mesh);
  engine?.disposeScene?.(mesh);
  return true;
}
