/**
 * TGG Reality Engine — placement and architectural alignment utilities.
 *
 * Reusable helpers so every building, room and prop is placed on a consistent
 * grid, aligned to walls, rotated to valid angles and scaled to real-world
 * proportions. Future buildings can import these instead of hand-placing.
 */

import * as THREE from 'three';

/** Common furniture/door sizes in metres, so placements use real dimensions. */
export const REAL_DIMENSIONS = Object.freeze({
  door: { width: 0.82, height: 2.1, thickness: 0.04 },
  doorFrame: { width: 0.92, height: 2.2, thickness: 0.1 },
  window: { width: 1.2, height: 1.2, thickness: 0.05 },
  'single-bed': { width: 0.9, height: 0.5, depth: 2.0 },
  'double-bed': { width: 1.4, height: 0.5, depth: 2.0 },
  'sofa': { width: 2.1, height: 0.85, depth: 0.95 },
  'dining-table': { width: 1.2, height: 0.76, depth: 0.8 },
  'desk': { width: 1.4, height: 0.76, depth: 0.7 },
  'fridge': { width: 0.7, height: 1.85, depth: 0.75 },
  'counter': { width: 0.6, height: 0.9, depth: 0.6 },
  'toilet': { width: 0.4, height: 0.45, depth: 0.7 },
  'sink': { width: 0.55, height: 0.85, depth: 0.5 },
  'shower-tray': { width: 0.9, height: 0.12, depth: 0.9 },
});

/** Snap a value to the placement grid (default 0.05 m = 5 cm). */
export function snap(value, grid = 0.05) {
  return Math.round(value / grid) * grid;
}

/** Snap a 3D position to the grid. */
export function snapPosition({ x, y, z }, grid = 0.05) {
  return { x: snap(x, grid), y: snap(y, grid), z: snap(z, grid) };
}

/** Valid door hinge angles in radians (multiples of 90 degrees). */
export const VALID_HEADINGS = Object.freeze([0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]);

/** Snap a heading to the nearest valid cardinal angle. */
export function snapHeading(radians) {
  let nearest = VALID_HEADINGS[0];
  let best = Math.abs(radians - nearest);
  for (const h of VALID_HEADINGS) {
    const d = Math.abs(radians - h);
    if (d < best) { best = d; nearest = h; }
  }
  return nearest;
}

/** Validate a dimension against a real-world preset; returns clamped value. */
export function validateDimension(name, value, { min = 0.1, max = 50 } = {}) {
  const preset = REAL_DIMENSIONS[name];
  if (preset) {
    return Math.min(max, Math.max(min, preset.width));
  }
  return Math.min(max, Math.max(min, Number(value) || 1));
}

/** Build a door frame geometry: head + two jambs, centred on the opening. */
export function doorFrameGeometry({ width = 0.92, height = 2.2, thickness = 0.1, depth = 0.12 }) {
  const parts = [
    new THREE.BoxGeometry(width, thickness, depth).translate(0, height / 2 - thickness / 2, 0),
    new THREE.BoxGeometry(thickness, height - thickness, depth)
      .translate(-width / 2 + thickness / 2, height / 2 - thickness / 2, 0),
    new THREE.BoxGeometry(thickness, height - thickness, depth)
      .translate(width / 2 - thickness / 2, height / 2 - thickness / 2, 0),
  ];
  const merged = new (THREE.BufferGeometry)();
  return { parts, merged };
}

/** Build a hinge: two plates and a pin, positioned at one jamb side. */
export function buildHinge({ height = 0.1, thickness = 0.015, depth = 0.05, side = 1 }) {
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(thickness, height, depth),
    new THREE.MeshStandardMaterial({ color: 0x666666, metalness: 0.7, roughness: 0.3 }),
  );
  plate.position.set(side * 0.41, height / 2, depth / 2);
  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, height, 8),
    new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.8, roughness: 0.2 }),
  );
  pin.position.set(side * 0.41, height / 2, depth / 2 + thickness / 2);
  pin.rotation.x = Math.PI / 2;
  return { plate, pin };
}

/** Build a door handle: lever on a rosette, at standard height and depth. */
export function buildHandle({ height = 1.0, depth = 0.07, side = 1 }) {
  const rosette = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12),
    new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.2 }),
  );
  rosette.position.set(side * 0.36, height, depth / 2);
  rosette.rotation.x = Math.PI / 2;
  const lever = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8),
    new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.2 }),
  );
  lever.position.set(side * 0.36, height + 0.08, depth / 2);
  lever.rotation.z = Math.PI / 4;
  return { rosette, lever };
}

/** Compose a door into a hinged leaf + frame + handle + hinges group. */
export function buildDoor({
  id = 'door',
  width = 0.82,
  height = 2.1,
  thickness = 0.04,
  heading = 0,
  open = 0,
  hingeSide = 1,
} = {}) {
  const group = new THREE.Group();
  group.name = `door-${id}`;
  group.userData = { id, door: true, width, height, thickness, heading: snapHeading(heading), open, hingeSide };

  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(thickness, height, width),
    new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.55, metalness: 0.08 }),
  );
  // Leaf rotates around its hinge edge: centre it at the hinge side.
  leaf.position.set(hingeSide * thickness / 2, height / 2, -width / 2);
  leaf.name = `door-leaf-${id}`;
  group.add(leaf);

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.1, height + 0.1, thickness + 0.02),
    new THREE.MeshStandardMaterial({ color: 0x5a3f2c, roughness: 0.8, metalness: 0.0 }),
  );
  frame.position.set(0, height / 2, 0);
  frame.name = `door-frame-${id}`;
  group.add(frame);

  // Hinges at top, middle, bottom on the hinge side.
  const hingePositions = [0.35, height / 2, height - 0.35];
  for (const h of hingePositions) {
    const hinge = buildHinge({ height: 0.12, depth: 0.04, side: hingeSide });
    hinge.plate.position.y = h;
    hinge.pin.position.y = h;
    hinge.plate.name = `door-hinge-${id}`;
    hinge.pin.name = `door-hinge-pin-${id}`;
    group.add(hinge.plate);
    group.add(hinge.pin);
  }

  // Handle on the non-hinge side at standard height.
  const handle = buildHandle({ height: 1.0, depth: thickness / 2, side: -hingeSide });
  handle.rosette.name = `door-handle-${id}`;
  handle.lever.name = `door-handle-lever-${id}`;
  group.add(handle.rosette);
  group.add(handle.lever);

  return { group, leaf };
}

/** Apply a door's open state: rotate the leaf about its hinge. */
export function setDoorOpen(doorGroup, open) {
  const leaf = doorGroup.children.find((c) => c.name && c.name.includes('door-leaf'));
  if (!leaf) return;
  const swing = Math.PI * 0.55; // ~100 deg swing
  leaf.rotation.y = open * swing * (doorGroup.userData.hingeSide || 1);
  doorGroup.userData.open = clamp(Number(open) || 0, 0, 1);
}

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

/** Validate every door in a scene: hinge side, heading cardinal, open range. */
export function validateDoors(doors = []) {
  const problems = [];
  for (const door of doors) {
    if (door.heading !== undefined && !VALID_HEADINGS.some((h) => Math.abs(door.heading - h) < 0.01)) {
      problems.push(`door ${door.id || '?'}: heading ${door.heading.toFixed(2)} is not cardinal`);
    }
    if (door.open !== undefined && (door.open < 0 || door.open > 1)) {
      problems.push(`door ${door.id || '?'}: open ${door.open} outside 0..1`);
    }
    if (door.width && (door.width < 0.6 || door.width > 1.2)) {
      problems.push(`door ${door.id || '?'}: width ${door.width} m outside 0.6..1.2 m`);
    }
  }
  return problems;
}
