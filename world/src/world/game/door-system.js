/**
 * TGG Reality Engine — realistic door system.
 *
 * Builds hinged doors with frames, handles and hinges, and connects them to the
 * existing door-collision.js footprint so a shut door is solid and an open door
 * is passable. Doors open around their actual hinge edge, not the centre.
 */

import * as THREE from 'three';
import { doorLeafFootprint, doorPanels, normaliseDoorOpen } from './door-collision.js';
import { buildDoor, setDoorOpen, validateDoors, snapHeading } from './placement-utils.js';

/** Normalise a door argument to { group, id }. Accepts { group, id } or a bare group. */
function normaliseDoor(door) {
  if (door && door.group) return { group: door.group, id: door.id };
  return { group: door, id: door.userData?.id || 'door' };
}

/** Build one door with hinge, frame, handle and collision footprint. */
export function buildRealisticDoor({
  id = 'door',
  x = 0, z = 0, y = 0,
  width = 0.82, height = 2.1, thickness = 0.04,
  heading = 0, open = 0, hingeSide = 1,
} = {}) {
  const { group, leaf } = buildDoor({ id, width, height, thickness, heading, open, hingeSide });
  group.position.set(x, y, z);
  const snapped = snapHeading(heading);
  group.rotation.y = snapped;
  group.userData.heading = snapped;
  setDoorOpen(group, open);
  return { group, leaf, id };
}

/** Convert a realistic door into a door-collision.js footprint descriptor. */
export function doorToFootprint(door) {
  const { group, id } = normaliseDoor(door);
  return {
    id,
    hingeX: group.position.x,
    hingeZ: group.position.z,
    width: group.userData.width,
    thickness: group.userData.thickness,
    heading: group.rotation.y,
    swing: Math.PI * 0.55,
    open: group.userData.open,
    hingeSide: group.userData.hingeSide,
  };
}

/** Solid door panels from a list of realistic doors (for the solver). */
export function solidDoorPanels(doors = [], { solidBelow = 0.35 } = {}) {
  const footprints = doors.map((door) => doorToFootprint(door));
  return doorPanels(footprints, { solidBelow });
}

/** Check whether a door currently blocks a world point (foot radius included). */
export function doorBlocksPoint(door, x, z, options = {}) {
  const footprint = doorToFootprint(door);
  return __doorBlocksPoint(footprint, x, z, options);
}

function __doorBlocksPoint(footprint, x, z, { radius = 0.42, solidBelow = 0.35 } = {}) {
  const open = normaliseDoorOpen(footprint.open);
  if (open >= solidBelow) return false;
  const box = doorLeafFootprint(footprint);
  return x + radius > box.minX && x - radius < box.maxX &&
    z + radius > box.minZ && z - radius < box.maxZ;
}

/** Validate a list of realistic doors. */
export function validateRealisticDoors(doors = []) {
  return validateDoors(doors.map((d) => normaliseDoor(d).group.userData));
}

/** Animate a door opening over time: returns the new open value clamped 0..1. */
export function animateDoor(door, delta, open = true, speed = 1.0) {
  const { group } = normaliseDoor(door);
  const current = group.userData.open || 0;
  const target = open ? 1 : 0;
  const step = delta * speed;
  const next = open ? Math.min(current + step, target) : Math.max(current - step, target);
  setDoorOpen(group, next);
  return next;
}

/** A passage leaf whose hinge, closed heading and sweep are shared by rendering and physics. */
export function buildPassageDoor({
  id, x, z, heading = 0, width, height = 2.1, thickness = 0.08,
  open = 1, hingeSide = 1, color = '#6b4a30', swing = Math.PI * 0.55, solidLeaf = false,
}) {
  const group = new THREE.Group();
  group.name = `door-${id}`;
  group.position.set(x, 0, z);
  group.userData = { id, width, height, thickness, heading, open, hingeSide, solidLeaf };
  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, thickness),
    new THREE.MeshStandardMaterial({ color, roughness: 0.72 }),
  );
  leaf.name = `door-leaf-${id}`;
  leaf.position.set(width / 2, height / 2, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  group.add(leaf);
  const setOpen = (amount) => {
    group.rotation.y = -(heading + amount * swing * hingeSide);
    group.userData.open = amount;
  };
  setOpen(open);
  return { id, hingeX: x, hingeZ: z, heading, width, thickness, swing, open, hingeSide, solidLeaf, group, setOpen };
}
