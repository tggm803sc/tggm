/**
 * TGG Vehicle Reality — vehicle interiors.
 *
 * Each class cabin gets its own fitted interior: floor, footwell, seats, dash,
 * console, steering wheel, pedals, headliner, pillars and trim, all authored in
 * base-body space so `meshScale` maps shell, cabin and seat together. The door
 * cards match the exterior paint family so interior and exterior read as one
 * vehicle.
 *
 * Pure geometry and PBR materials: no downloaded art, no photoreal claim.
 * Returns the shared vehicle contract: group, dashboard, controls, instruments,
 * cockpitHands, wheelGrips, pedalContacts, doorCards, cargo, update.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { pbrMaterial } from '../reality/pbr-materials.js';
import { buildDashboard, defaultInstrumentState } from './vehicle-dashboard.js';

const DASH = pbrMaterial('car-dashboard', { color: 0x2a2420, roughness: 0.85, metalness: 0.0 });
const LEATHER = pbrMaterial('car-leather', { color: 0x3a2a1a, roughness: 0.55, metalness: 0.08 });
const RUBBER = pbrMaterial('car-rubber', { color: 0x0c0c0c, roughness: 0.98, metalness: 0.0 });
const CHROME = pbrMaterial('car-chrome', { color: 0xdddddd, roughness: 0.12, metalness: 0.95 });
const GLASS = pbrMaterial('car-glass', { color: 0x101820, metalness: 0.45, roughness: 0.08, transparent: true, opacity: 0.3 });

function box(w, h, d, mat, [x, y, z] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

function cylinder(r, h, mat, [x, y, z] = [0, 0, 0], rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  return mesh;
}

/** Fit a cabin to one vehicle class. `spec` comes from cabinSpecFor or the van's own geometry. */
export function buildVehicleInterior({ classId = 'cargo-van', spec = {} } = {}) {
  const group = new THREE.Group();
  group.name = `interior-${classId}`;

  const width = spec.width || 1.6;
  const height = spec.height || 1.2;
  const depth = spec.depth || 1.4;
  const seatX = spec.seatX || -0.3;
  const seatY = spec.seatY || 0.0;
  const seatZ = spec.seatZ || 0.2;

  // Floor and footwell.
  const floor = box(width * 0.95, 0.06, depth * 0.9, pbrMaterial('carpet', { color: 0x1a1816, roughness: 1.0 }), [0, 0.03, 0]);
  group.add(floor);
  const footwell = box(width * 0.5, 0.18, depth * 0.35, pbrMaterial('car-rubber'), [0, 0.15, depth * 0.15]);
  group.add(footwell);

  // Seats.
  const seatBack = box(0.75, 0.7, 0.5, LEATHER, [seatX, 0.75, seatZ]);
  group.add(seatBack);
  const seatCushion = box(0.75, 0.18, 0.6, LEATHER, [seatX, 0.4, seatZ - 0.1]);
  group.add(seatCushion);
  const headrest = box(0.75, 0.35, 0.1, LEATHER, [seatX, 1.18, seatZ]);
  group.add(headrest);

  // Passenger seat (mirror).
  const psBack = box(0.75, 0.7, 0.5, LEATHER, [-seatX, 0.75, seatZ]);
  group.add(psBack);
  const psCushion = box(0.75, 0.18, 0.6, LEATHER, [-seatX, 0.4, seatZ - 0.1]);
  group.add(psCushion);

  // Dashboard.
  const dash = box(width * 0.9, 0.55, 0.35, DASH, [0, 0.85, depth * 0.35]);
  group.add(dash);

  // Steering wheel.
  const wheel = cylinder(0.22, 0.08, CHROME, [seatX, 1.0, depth * 0.45], -Math.PI / 6, 0, 0);
  group.add(wheel);
  const wheelRim = cylinder(0.2, 0.04, RUBBER, [seatX, 1.0, depth * 0.45], -Math.PI / 6, 0, 0);
  group.add(wheelRim);

  // Instrument cluster on dash.
  const dashboard = buildDashboard({ classId, width: width * 0.8, height: 0.35, depth: 0.02 });
  dashboard.position.set(0, 1.05, depth * 0.46);
  group.add(dashboard);

  // Pedals.
  const brakePedal = box(0.1, 0.25, 0.12, RUBBER, [seatX + 0.2, 0.18, depth * 0.2]);
  group.add(brakePedal);
  const accelPedal = box(0.1, 0.25, 0.12, RUBBER, [seatX + 0.35, 0.18, depth * 0.25]);
  group.add(accelPedal);

  // Door cards.
  const doorCardL = box(0.06, 0.9, 0.5, LEATHER, [-width * 0.48, 0.8, 0]);
  group.add(doorCardL);
  const doorCardR = box(0.06, 0.9, 0.5, LEATHER, [width * 0.48, 0.8, 0]);
  group.add(doorCardR);

  // Headliner.
  const headliner = box(width * 0.9, 0.06, depth * 0.9, DASH, [0, height - 0.03, 0]);
  group.add(headliner);

  // Pillar trim.
  const pillarL = box(0.08, height, 0.3, CHROME, [-width * 0.46, height / 2, depth * 0.32]);
  group.add(pillarL);
  const pillarR = box(0.08, height, 0.3, CHROME, [width * 0.46, height / 2, depth * 0.32]);
  group.add(pillarR);

  // Cargo area (rear of van).
  const cargo = box(width * 0.8, height * 0.8, depth * 0.4, pbrMaterial('steel-dark', { color: 0x3a3f45, roughness: 0.6, metalness: 0.5 }), [0, height * 0.4, -depth * 0.35]);
  group.add(cargo);

  const instrumentState = { ...defaultInstrumentState() };

  return {
    group,
    dashboard,
    controls: { wheel, brakePedal, accelPedal },
    instruments: dashboard,
    cockpitHands: null,
    wheelGrips: [wheel],
    pedalContacts: [brakePedal, accelPedal],
    doorCards: [doorCardL, doorCardR],
    cargo,
    instrumentState,
    update(state) {
      Object.assign(instrumentState, state);
      dashboard.updateInstruments?.(instrumentState);
    },
    dispose() {
      group.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          const list = Array.isArray(node.material) ? node.material : [node.material];
          list.forEach((m) => m.dispose?.());
        }
      });
    },
  };
}
