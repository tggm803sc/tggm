/**
 * Vehicle assembly and cleanup.
 *
 * The factory is the only place that knows which builder belongs to a vehicle
 * id. Everything downstream reads the shared `userData` contract:
 *
 *   driverSeat, seats, paint, dashboard, controls, instruments,
 *   updateInstruments, cockpitHands, wheelGrips, pedalContacts, lights
 *
 * All three bodies are procedural today. The factory still owns the lifecycle so
 * a future GLB-backed vehicle can load and dispose through the same path.
 */
import { makeVan } from './meshes.js';
import { makeSedan } from './sedan.js';
import { makeMotorcycle } from './motorcycle.js';
import { makeCoupe, makeMuscle, makeSuv, makePickup } from './vehicle-bodies.js';
import { garageRim } from '../garage.js';
import { vehicleConfig, isVehicleType } from './vehicle-config.js';
import { addMotorsBodyDetail } from './motors-body-detail.js';

// Every builder takes the class config and builds to it. The three shared
// bodies ignore the argument and keep their authored footprint; the four
// class-specific bodies read it for their motion rig numbers.
const BUILDERS = Object.freeze({
  'cargo-van': makeVan,
  'performance-sedan': makeSedan,
  motorcycle: makeMotorcycle,
  coupe: makeCoupe,
  muscle: makeMuscle,
  suv: makeSuv,
  pickup: makePickup,
});

/**
 * Build one vehicle by id; unknown ids throw instead of becoming a van.
 *
 * A class either has its own builder or names the body it borrows (`bodyId`).
 * A borrowed body is scaled to the class's own dimensions, so the nine-class
 * collection is nine real sizes on two silhouettes rather than nine ids that
 * all spawn the same cargo box.
 */
export function buildVehicle(id, { paint = null, rim = null } = {}) {
  if (!isVehicleType(id)) throw new Error(`Unknown vehicle type: ${id}`);
  const config = vehicleConfig(id);
  const body = config.bodyId || config.id;
  const builder = BUILDERS[body];
  if (!builder) throw new Error(`No builder registered for vehicle body: ${body}`);
  const mesh = builder(config);
  // Every body — shared or class-specific — is authored in base-body space and
  // the class scale maps it to its class size. The class cabins are authored in
  // the same space (see class-cabin.js), so shell, cabin and seat scale as one
  // piece; skipping this scale put the showroom camera inside the car.
  if (config.meshScale) {
    mesh.scale.set(config.meshScale.x, config.meshScale.y, config.meshScale.z);
  }
  addMotorsBodyDetail(mesh, config);
  mesh.name = config.meshName;
  mesh.userData.vehicleId = config.id;
  mesh.userData.vehicleConfig = config;
  if(config.motors){
    mesh.userData.driverSeat=config.driverSeat;
    mesh.userData.seats=config.seats;
    mesh.userData.seatCount=config.seats.length;
    mesh.userData.motorsClass=config.motors;
  }
  // A low-seat fit may lower the cushion without touching the seat back or the
  // cabin. The cushion list is a vehicle contract; the factory applies the
  // vehicle-specific number once, at build time.
  const cushionDrop = Number(config.seatFit?.seatCushionDrop) || 0;
  if (cushionDrop && Array.isArray(mesh.userData.seatCushions)) {
    mesh.userData.seatCushions.forEach((cushion) => {
      cushion.position.y -= cushionDrop;
    });
  }
  if (paint && mesh.userData.paint) mesh.userData.paint.color.set(paint);
  applyVehicleRim(mesh, rim);
  return mesh;
}

/** Style wheel aluminum without recoloring tires, brake discs or body trim. */
export function applyVehicleRim(mesh, id) {
  const mat = mesh?.userData?.rimMaterial;
  if (!mat?.color) return false;
  if (mat.userData.stockRimColor == null) mat.userData.stockRimColor=mat.color.getHex();
  const rim = garageRim(id);
  mat.color.set(rim?.color || mat.userData.stockRimColor);
  return true;
}

/** Dispose a vehicle subtree after the scene has detached it. */
export function disposeVehicle(engine, mesh) {
  if (!mesh) return false;
  mesh.parent?.remove(mesh);
  engine?.disposeScene?.(mesh);
  return true;
}
