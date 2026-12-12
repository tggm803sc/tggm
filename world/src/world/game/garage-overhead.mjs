/**
 * Prototype for tracker 4: a sectional overhead door. Runtime integration
 * supplies current foot/vehicle footprints and clearance, never renderer state.
 */
import * as THREE from 'three';

export const GARAGE_OVERHEAD = Object.freeze({
  minX: 10.4, maxX: 13.6, sillZ: 5.6, height: 2.52,
  trackRadius: 0.34, depth: 0.09, sections: 12, speed: 1.55,
});
const GAP = 0.012;
const HEADROOM = 0.025;
const HOLD_MARGIN = 0.24;
const EPS = 1e-8;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const trackFloor = ({ height, trackRadius }) => height - trackRadius;
const bendLength = ({ trackRadius }) => Math.PI * trackRadius / 2;
export const fullTravel = door => trackFloor(door) + bendLength(door);

export function panelTrack(distance, door = GARAGE_OVERHEAD) {
  const straight = trackFloor(door);
  if (distance <= straight) return { y: distance, z: door.sillZ, tilt: 0 };
  const bend = bendLength(door);
  const theta = Math.min(Math.PI / 2, (distance - straight) / door.trackRadius);
  return { y: straight + door.trackRadius * Math.sin(theta),
    z: door.sillZ - door.trackRadius * (1 - Math.cos(theta)) - Math.max(0, distance - straight - bend),
    tilt: -theta };
}

// Axis projections conservatively enclose oriented car footprints; no speed
// or driver-seat filter. A parked car and a walking body both hold the door.
export function sillOccupied(occupants, door = GARAGE_OVERHEAD) {
  if (!Array.isArray(occupants)) return true;
  return occupants.some(body => {
    const { x, z, radius, halfWidth = radius, halfLength = radius, heading = 0 } = body || {};
    if (![x, z, halfWidth, halfLength, heading].every(Number.isFinite) || halfWidth <= 0 || halfLength <= 0) return true;
    const rx = Math.abs(Math.cos(heading)) * halfWidth + Math.abs(Math.sin(heading)) * halfLength;
    const rz = Math.abs(Math.sin(heading)) * halfWidth + Math.abs(Math.cos(heading)) * halfLength;
    return x + rx >= door.minX - HOLD_MARGIN && x - rx <= door.maxX + HOLD_MARGIN &&
      z + rz >= door.sillZ - door.trackRadius - door.depth / 2 - HOLD_MARGIN &&
      z - rz <= door.sillZ + door.depth / 2 + HOLD_MARGIN;
  });
}

export function advanceOverhead(lift, { requestedOpen = false, occupants = null, dt = 0 } = {}, door = GARAGE_OVERHEAD) {
  const travel = fullTravel(door);
  const previous = clamp(Number(lift) || 0, 0, travel);
  const heldOpen = sillOccupied(occupants, door);
  const target = requestedOpen || heldOpen ? travel : 0;
  const step = clamp(Number(dt) || 0, 0, 0.125) * door.speed;
  return { lift: previous + clamp(target - previous, -step, step), heldOpen, target };
}

export function openClearance(lift, door = GARAGE_OVERHEAD) {
  const distance = clamp(Number(lift) || 0, 0, fullTravel(door));
  const pitch = door.height / door.sections;
  const { y, tilt } = panelTrack(distance + pitch / 2, door);
  // Exact lowest surface of the lowermost rendered box, including depth
  // while it rounds the overhead bend.
  return Math.max(0, y - Math.abs(Math.cos(tilt)) * (pitch - GAP) / 2
    - Math.abs(Math.sin(tilt)) * door.depth / 2);
}

export function overheadBarrier(lift, occupantHeight, door = GARAGE_OVERHEAD) {
  const bottom = openClearance(lift, door);
  if (Number.isFinite(occupantHeight) && bottom + EPS >= occupantHeight + HEADROOM) return null;
  return { minX: door.minX, maxX: door.maxX, minZ: door.sillZ - door.depth / 2, maxZ: door.sillZ + door.depth / 2,
    minY: bottom, maxY: door.height, tag: 'door:chester-garage-overhead' };
}

export function buildOverheadPanels(door = GARAGE_OVERHEAD) {
  const pitch = door.height / door.sections;
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(door.maxX - door.minX, pitch - GAP, door.depth),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.43, metalness: 0.27 }),
    door.sections,
  );
  mesh.name = 'garage-overhead-sectional-panels';
  mesh.userData.dynamic = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const model = new THREE.Object3D();
  const x = (door.minX + door.maxX) / 2;
  for (let i = 0; i < door.sections; i++) mesh.setColorAt(i, new THREE.Color(i % 2 ? '#71767b' : '#62686e'));
  function setLift(lift) {
    const offset = clamp(Number(lift) || 0, 0, fullTravel(door));
    for (let i = 0; i < door.sections; i++) {
      const p = panelTrack(offset + (i + 0.5) * pitch, door);
      model.position.set(x, p.y, p.z);
      model.rotation.x = p.tilt;
      model.updateMatrix();
      mesh.setMatrixAt(i, model.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  setLift(0);
  return { mesh, setLift };
}
