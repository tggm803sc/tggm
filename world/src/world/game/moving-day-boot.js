import * as THREE from 'three';
import { box, material } from './meshes.js';

const SEDANS = new Set(['family-sedan', 'compact-sedan']);

/** Presentation reads existing progress. It never modifies the save or collision. */
export function showMovingDayCargo({
  vehicleId, activeVehicleId, pending, done, inGarage, onFoot, reachable, stopped,
} = {}) {
  return SEDANS.has(vehicleId) && vehicleId === activeVehicleId &&
    pending === true && inGarage === true && onFoot === true &&
    reachable === true && stopped === true && Array.isArray(done) &&
    ['pack', 'gear', 'load'].every(id => done.includes(id));
}

export function createMovingDayBoot({ rear, lid, paint, frontZ, backZ, deckY, beltY }) {
  const pivot = new THREE.Group();
  pivot.name = 'moving-day-boot-hinge';
  pivot.position.set(0, deckY, frontZ);
  lid.position.sub(pivot.position);
  pivot.add(lid);

  const bay = new THREE.Group();
  bay.name = 'moving-day-boot-bay';
  bay.visible = false;
  const center = (frontZ + backZ) / 2;
  const length = Math.abs(frontZ - backZ);
  const liner = material('#25272b', { roughness: 0.92 });
  const cardboard = material('#a86e3c', { roughness: 0.94 });
  const tape = material('#cab288', { roughness: 0.93 });
  const caseMat = material('#20232a', { roughness: 0.83 });
  const caseTrim = material('#83868d', { roughness: 0.62, metalness: 0.18 });

  bay.add(box(1.86, 0.065, length, paint, [0, 0.315, center]));
  bay.add(box(1.66, 0.025, length - 0.09, liner, [0, 0.36, center]));
  const sideHeight = Math.max(0.2, beltY - 0.36);
  for (const x of [-0.88, 0.88]) {
    bay.add(box(0.10, sideHeight, length, paint, [x, 0.36 + sideHeight / 2, center]));
  }
  bay.add(box(1.70, 0.27, 0.06, liner, [0, 0.495, backZ + 0.025]));

  const cargo = new THREE.Group();
  cargo.name = 'moving-day-boxes-and-gear';
  for (const [x, z, w, h, depth] of [[-0.43, center + 0.13, 0.45, 0.26, 0.37], [0.08, center + 0.18, 0.40, 0.23, 0.34]]) {
    const carton = box(w, h, depth, cardboard, [x, 0.375 + h / 2, z]);
    carton.name = 'moving-day-carton';
    cargo.add(carton, box(0.045, 0.008, depth - 0.018, tape, [x, 0.379 + h, z]));
  }
  const caseZ = center - 0.29;
  const gear = box(0.76, 0.19, 0.27, caseMat, [0.33, 0.47, caseZ]);
  gear.name = 'moving-day-equipment-case';
  cargo.add(gear);
  for (const x of [0.05, 0.60]) cargo.add(box(0.028, 0.197, 0.274, caseTrim, [x, 0.47, caseZ]));
  bay.add(cargo);
  const rig = {
    pivot, bay, cargo, rear, open: false,
    setOpen(open) {
      if (open === rig.open) return;
      rig.open = open;
      pivot.rotation.x = open ? 0.76 : 0;
      bay.visible = open;
      rear.visible = !open;
    },
  };
  return rig;
}
