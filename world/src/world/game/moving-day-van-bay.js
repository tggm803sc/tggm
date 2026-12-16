import * as THREE from 'three';
import { box, material } from './meshes.js';

export function showMovingDayVanCargo({
  activeVehicleId, pending, done, inGarage, reachable, onFoot, stopped,
} = {}) {
  return activeVehicleId === 'cargo-van' && pending === true && inGarage === true &&
    reachable === true && onFoot === true && stopped === true && Array.isArray(done) &&
    ['pack', 'gear', 'load'].every(item => done.includes(item));
}

/** Optional visual opening; the normal body, player doors and wheels stay as authored. */
export function createMovingDayVanBay({ cargo, rearDetail, paint }) {
  const bay = new THREE.Group();
  bay.name = 'moving-day-van-bay';
  bay.visible = false;
  const liner = material('#47474a', { roughness: 0.9 });
  const rubber = material('#25262a', { roughness: 0.95 });
  const cardboard = material('#a77246', { roughness: 0.9 });
  const tape = material('#dac098', { roughness: 0.8 });
  const caseMat = material('#24262e', { roughness: 0.86 });
  const trim = material('#858b97', { metalness: 0.13, roughness: 0.65 });

  const floor = 1.105;
  bay.add(box(2.30, 0.08, 3.35, paint, [0, 2.205, -0.775]));
  bay.add(box(2.20, 0.075, 3.35, liner, [0, floor - 0.0375, -0.775]));
  bay.add(box(2.16, 1.10, 0.10, rubber, [0, 1.65, 0.85]));
  for (const sign of [-1, 1]) {
    bay.add(box(0.12, 1.10, 3.35, paint, [sign * 1.09, 1.65, -0.775]));
    // Park both leaves alongside the body, not across Jordan's loading path.
    const leaf = box(0.07, 1.07, 1.12, paint, [sign * 1.149, 1.65, -1.88]);
    leaf.name = 'moving-day-van-folded-rear-door';
    leaf.add(box(0.025, 0.16, 0.065, rubber, [sign * 0.040, -0.12, 0.35]));
    bay.add(leaf);
  }
  bay.add(box(2.15, 0.065, 0.06, rubber, [0, 2.16, -2.45]));

  const payload = new THREE.Group();
  payload.name = 'moving-day-van-boxes-and-gear';
  for (const [x, z, w, h, d] of [[-0.50, -1.86, 0.56, 0.46, 0.56], [0.12, -1.41, 0.48, 0.37, 0.50]]) {
    const carton = box(w, h, d, cardboard, [x, floor + h / 2, z]);
    carton.name = 'moving-day-van-carton';
    payload.add(carton, box(0.052, 0.010, d - 0.02, tape, [x, floor + h + 0.005, z]));
  }
  const gear = box(0.80, 0.29, 0.39, caseMat, [0.38, floor + 0.145, -2.13]);
  gear.name = 'moving-day-van-gear-case';
  payload.add(gear);
  for (const x of [0.08, 0.68]) payload.add(box(0.035, 0.297, 0.400, trim, [x, floor + 0.1485, -2.13]));
  bay.add(payload);

  const rig = {
    bay,
    payload,
    get open() { return bay.visible; },
    setOpen(allow) {
      bay.visible = Boolean(allow);
      cargo.visible = !bay.visible;
      rearDetail.visible = !bay.visible;
    },
  };
  return rig;
}
